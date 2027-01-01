import {
  useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition,
  type MouseEvent, type TransitionStartFunction,
} from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { LanguagePicker, useLocale, useMessages } from "../i18n/Language";
import { publicPlayer } from "../i18n/public_player";
import { PageLoading } from "../app/PageLoading";
import { useDocumentTitle } from "../app/useDocumentTitle";
import { loadVisitorPage, loadVisitorProfile } from "../cloud/sharing_visitor";
import {
  PUBLIC_PLAYER_UID_PATTERN,
  type PublicCatalogPageSnapshot,
  type PublicProfileSnapshot,
} from "../cloud/sharing_common";
import { game } from "../i18n/game";
import { stats, winRateLabel } from "../i18n/stats";
import { replayRowTitles } from "../replay/local_replay";
import { playerWinRate } from "../profile/player_stats";
import { Icon } from "../ui/Icon";
import { ReplayThumbnail } from "./ReplayThumbnail";
import {
  publicGameDetails,
  publicLogicalPageCount,
  publicLogicalPageEntries,
  publicLogicalPagePhysicalIds,
  publicProfileDateLabel,
} from "./public_catalog";
import {
  makePublicReplayReturn,
  publicProfileHref,
  publicProfilePath,
  publicReplayControlId,
  publicReplayPath,
  publicReplayReturnFromState,
  requestedPublicPage,
  rememberPublicReplayReturnInCurrentHistory,
  type PublicReplayReturn,
} from "./public_player_navigation";
import styles from "./PublicPlayerRoute.module.css";

const PUBLIC_PAGE_IDS = [0, 1, 2, 3] as const;

type ProfileIssue = "shortLink" | "unavailableProfile" | "changed" | "connection";

interface PublicPlayerView {
  uid: string;
  requestKey: number;
  status: "loading" | "unavailable" | "error" | "ready";
  profile?: PublicProfileSnapshot;
  counts: [number, number, number, number] | null;
  pageCache: Partial<Record<number, PublicCatalogPageSnapshot>>;
  pageIndex: number;
  pageLoading: boolean;
  pageErrorIndex: number | null;
  message: ProfileIssue | null;
}

function isUnavailableReadError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) return false;
  const code = (error as { code?: unknown }).code;
  if (typeof code !== "string") return false;
  const parts = code.split("/");
  const codeName = parts[parts.length - 1] ?? code;
  return ["permission-denied", "not-found"].includes(codeName);
}

function unavailableView(uid: string, message: ProfileIssue, requestKey: number): PublicPlayerView {
  return {
    uid,
    requestKey,
    status: message === "changed" || message === "connection" ? "error" : "unavailable",
    counts: null,
    pageCache: {},
    pageIndex: 0,
    pageLoading: false,
    pageErrorIndex: null,
    message,
  };
}

function compactViewport(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(max-width: 720px)").matches;
}

function profileScrollElement(page: HTMLElement | null): HTMLElement | null {
  // The app shell scrolls main on desktop and the document in portrait.
  if (page && page.scrollHeight > page.clientHeight + 1) return page;
  return document.scrollingElement instanceof HTMLElement ? document.scrollingElement : page;
}

function requestedLogicalPage(search: string, counts: readonly number[]): number {
  const pageCount = publicLogicalPageCount(counts);
  return pageCount === 0 ? 0 : Math.min(requestedPublicPage(search) - 1, pageCount - 1);
}

class PublishedGamesChanged extends Error {}

function readIssue(error: unknown): ProfileIssue {
  if (error instanceof PublishedGamesChanged) return "changed";
  return isUnavailableReadError(error) ? "unavailableProfile" : "connection";
}

async function loadConsistentPages(profile: PublicProfileSnapshot, pageIds: readonly number[]) {
  const results = await Promise.all(pageIds.map(async (pageId) => {
    let page;
    try {
      page = await loadVisitorPage(profile.uid, pageId);
    } catch (error) {
      if (isUnavailableReadError(error)) throw error;
      // A logical page can span several documents. Defer a retryable failure
      // so it cannot hide a denial or a changed catalog in another response.
      return { error };
    }
    // Each catalog write updates the root in the same commit. A newer
    // document proves that even a same-size catalog has changed.
    if (!page || page.uid !== profile.uid || page.pageId !== pageId || page.generation !== profile.generation
      || Date.parse(page.updatedAt) > Date.parse(profile.updatedAt)
      || (profile.catalogPageCounts && page.entries.length !== profile.catalogPageCounts[pageId])) {
      throw new PublishedGamesChanged();
    }
    return page;
  }));
  return results.map((result) => {
    if ("error" in result) throw result.error;
    return result;
  });
}

export function PublicPlayerRoute() {
  // Show progress during navigation without forcing a new Suspense fallback
  // to stay on screen for fast loads. Back remounts the list so the title
  // and focused row follow the restored history entry.
  const [opening, startReplay] = useTransition();
  return opening
    ? <PageLoading message="loadingShared" />
    : <PublicPlayer startReplay={startReplay} />;
}

function PublicPlayer({ startReplay }: { startReplay: TransitionStartFunction }) {
  const t = useMessages(publicPlayer);
  const g = useMessages(game);
  const st = useMessages(stats);
  const locale = useLocale();
  useDocumentTitle(t.title);
  const location = useLocation();
  const navigate = useNavigate();
  const uid = new URLSearchParams(location.search).get("id") ?? "";
  const [retryKey, setRetryKey] = useState(0);
  const [view, setView] = useState<PublicPlayerView | null>(null);
  const [linkMessage, setLinkMessage] = useState<"copied" | "manual" | null>(null);
  const [copyFallbackKey, setCopyFallbackKey] = useState(0);
  const [detailsOpen, setDetailsOpen] = useState(() => !compactViewport());
  const requestRef = useRef(0);
  const pageRequestRef = useRef(0);
  const pageRef = useRef<HTMLElement>(null);
  const linkRef = useRef<HTMLInputElement>(null);
  const reloadRef = useRef<HTMLButtonElement>(null);
  const pageErrorRef = useRef<HTMLDivElement>(null);
  const retryPageRef = useRef<HTMLButtonElement>(null);
  const restorationRef = useRef({ key: location.key, done: false });
  const copyFallbackPendingRef = useRef(false);
  const locationRef = useRef(location);
  locationRef.current = location;

  useEffect(() => {
    setLinkMessage(null);
    copyFallbackPendingRef.current = false;
    setDetailsOpen(!compactViewport());
  }, [uid]);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;
    const media = window.matchMedia("(max-width: 720px)");
    const updateDetails = () => setDetailsOpen(!media.matches);
    updateDetails();
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", updateDetails);
      return () => media.removeEventListener("change", updateDetails);
    }
    media.addListener(updateDetails);
    return () => {
      media.removeListener(updateDetails);
    };
  }, []);

  useEffect(() => {
    const request = ++requestRef.current;
    let cancelled = false;
    const current = () => !cancelled && requestRef.current === request;

    if (!PUBLIC_PLAYER_UID_PATTERN.test(uid)) {
      setView(unavailableView(uid, "shortLink", retryKey));
      return () => { cancelled = true; };
    }

    setView({
      uid,
      requestKey: retryKey,
      status: "loading",
      counts: null,
      pageCache: {},
      pageIndex: 0,
      pageLoading: false,
      pageErrorIndex: null,
      message: null,
    });

    void (async () => {
      try {
        const profile = await loadVisitorProfile(uid);
        if (!current()) return;
        if (!profile?.enabled || profile.uid !== uid) {
          setView(unavailableView(uid, "unavailableProfile", retryKey));
          return;
        }

        let counts: [number, number, number, number];
        let pageCache: Partial<Record<number, PublicCatalogPageSnapshot>> = {};
        if (profile.catalogPageCounts === null) {
          const legacyPages = await loadConsistentPages(profile, PUBLIC_PAGE_IDS);
          if (!current()) return;
          counts = legacyPages.map((page) => page.entries.length) as [number, number, number, number];
          pageCache = Object.fromEntries(legacyPages.map((page) => [page.pageId, page]));
        } else {
          counts = [...profile.catalogPageCounts] as [number, number, number, number];
        }

        const requestedPageIndex = requestedLogicalPage(locationRef.current.search, counts);
        const pageCount = publicLogicalPageCount(counts);
        setView({
          uid,
          requestKey: retryKey,
          status: "ready",
          profile,
          counts,
          pageCache,
          pageIndex: requestedPageIndex,
          pageLoading: pageCount > 0 && Object.keys(pageCache).length === 0,
          pageErrorIndex: null,
          message: null,
        });
      } catch (error) {
        if (!current()) return;
        setView(unavailableView(uid, readIssue(error), retryKey));
      }
    })();

    return () => { cancelled = true; };
  }, [retryKey, uid]);

  const visibleView = view?.uid === uid && view.requestKey === retryKey ? view : null;
  const profileChanged = visibleView?.message === "changed";
  const pageFailed = visibleView?.pageErrorIndex != null;
  useLayoutEffect(() => {
    if (profileChanged) reloadRef.current?.focus();
    if (pageFailed) {
      // Restoring the previous rows can push the error below the viewport.
      // Keep the explanation and retry action together.
      retryPageRef.current?.focus({ preventScroll: true });
      pageErrorRef.current?.scrollIntoView?.({ block: "center", inline: "nearest" });
    }
  }, [pageFailed, profileChanged]);

  const pageCount = visibleView?.counts ? publicLogicalPageCount(visibleView.counts) : 0;
  const visibleEntries = useMemo(() => (
    visibleView?.counts
      ? publicLogicalPageEntries(visibleView.counts, visibleView.pageCache, visibleView.pageIndex)
      : []
  ), [visibleView?.counts, visibleView?.pageCache, visibleView?.pageIndex]);
  const visibleRows = useMemo(() => visibleView?.profile
    ? visibleEntries.map((entry) => ({ entry, details: publicGameDetails(entry, visibleView.profile!.uid) }))
    : [], [visibleEntries, visibleView?.profile]);
  const rowTitles = replayRowTitles(visibleRows.map(({ entry }) => entry.title), g.repeatedTitle);
  const sharedGameCount = visibleView?.counts?.reduce((sum, count) => sum + count, 0) ?? 0;
  const countLabel = t.publishedCount(sharedGameCount);
  const sharedStats = visibleView?.profile?.sharedStats ?? null;
  const winRate = sharedStats ? playerWinRate(sharedStats) : null;

  useEffect(() => {
    if (!visibleView?.profile || !visibleView.counts || visibleView.status !== "ready") return undefined;

    const targetPageIndex = requestedLogicalPage(location.search, visibleView.counts);
    const canonicalPath = publicProfilePath(uid, targetPageIndex);
    if (`${location.pathname}${location.search}` !== canonicalPath) {
      navigate(canonicalPath, { replace: true, state: location.state });
      return undefined;
    }

    const neededPageIds = pageCount > 0
      ? publicLogicalPagePhysicalIds(visibleView.counts, targetPageIndex)
      : [];
    const missingPageIds = neededPageIds.filter((pageId) => !visibleView.pageCache[pageId]);
    const routeKey = location.key;
    const request = ++pageRequestRef.current;
    let cancelled = false;
    const current = () => !cancelled
      && pageRequestRef.current === request
      && locationRef.current.key === routeKey;

    if (missingPageIds.length === 0) {
      setView((currentView) => currentView?.uid === uid && currentView.status === "ready"
        ? {
          ...currentView,
          pageIndex: targetPageIndex,
          pageLoading: false,
          pageErrorIndex: targetPageIndex === currentView.pageIndex ? currentView.pageErrorIndex : null,
        }
        : currentView);
      return () => { cancelled = true; };
    }

    setView((currentView) => currentView?.uid === uid && currentView.status === "ready"
      ? { ...currentView, pageLoading: true, pageErrorIndex: null }
      : currentView);

    void (async () => {
      try {
        const loadedPages = await loadConsistentPages(visibleView.profile!, missingPageIds);
        if (!current()) return;
        const pageCache = {
          ...visibleView.pageCache,
          ...Object.fromEntries(loadedPages.map((page) => [page.pageId, page])),
        };
        setView((currentView) => currentView?.uid === uid && currentView.status === "ready"
          ? {
            ...currentView,
            pageCache,
            pageIndex: targetPageIndex,
            pageLoading: false,
            pageErrorIndex: null,
          }
          : currentView);
      } catch (error) {
        const issue = readIssue(error);
        if (issue !== "connection") {
          // Back cancels a page change, but a denial or mismatch still
          // invalidates the snapshot that requested it. Never clear a
          // different player or a newly loaded profile.
          setView((currentView) => currentView?.status === "ready"
            && currentView.profile === visibleView.profile && currentView.requestKey === retryKey
            ? unavailableView(uid, issue, retryKey)
            : currentView);
          return;
        }
        if (!current()) return;
        setView((currentView) => currentView?.uid === uid && currentView.status === "ready"
          ? {
            ...currentView,
            pageLoading: false,
            pageErrorIndex: targetPageIndex,
          }
          : currentView);
        if (targetPageIndex !== visibleView.pageIndex) {
          navigate(publicProfilePath(uid, visibleView.pageIndex), { replace: true, state: null });
        }
      }
    })();

    return () => {
      cancelled = true;
      if (pageRequestRef.current === request) pageRequestRef.current += 1;
    };
  }, [
    location.key,
    location.pathname,
    location.search,
    location.state,
    navigate,
    pageCount,
    retryKey,
    uid,
    visibleView?.counts,
    visibleView?.profile,
    visibleView?.status,
  ]);

  const returnOrigin = publicReplayReturnFromState(location.state);
  useLayoutEffect(() => {
    if (restorationRef.current.key !== location.key) {
      restorationRef.current = { key: location.key, done: false };
    }
    if (restorationRef.current.done || !returnOrigin || returnOrigin.uid !== uid || !visibleView) return;
    if (visibleView.status === "loading" || (visibleView.status === "ready" && visibleView.pageLoading)) return;
    if (visibleView.status === "ready" && visibleView.counts
      && visibleView.pageIndex !== requestedLogicalPage(location.search, visibleView.counts)) return;

    restorationRef.current.done = true;
    // Keep focus on the recovery action when the replay row is unavailable.
    if (profileChanged || pageFailed) return;
    const title = document.getElementById("public-player-title");
    const scroller = profileScrollElement(pageRef.current);
    if (visibleView.status === "ready" && visibleView.pageIndex + 1 === returnOrigin.page) {
      const trigger = returnOrigin.focusFingerprint
        ? document.getElementById(publicReplayControlId(returnOrigin.focusFingerprint))
        : null;
      if (scroller) scroller.scrollTop = trigger ? returnOrigin.scrollTop : 0;
      (trigger instanceof HTMLElement ? trigger : title)?.focus({ preventScroll: true });
      // A different viewport or collapsed details can move the row away from
      // its saved pixel offset. Keep the restored keyboard target visible.
      trigger?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    } else {
      if (scroller) scroller.scrollTop = 0;
      title?.focus({ preventScroll: true });
    }
  }, [location.key, location.state, pageFailed, profileChanged, returnOrigin, uid, visibleView]);

  useLayoutEffect(() => {
    if (!copyFallbackPendingRef.current || !detailsOpen || !linkRef.current) return;
    copyFallbackPendingRef.current = false;
    linkRef.current.focus();
    linkRef.current.select();
  }, [copyFallbackKey, detailsOpen, linkMessage]);

  const loadingProfile = !visibleView || visibleView.status === "loading";
  const retryLabel = loadingProfile ? t.loading : profileChanged ? t.reload : t.retryProfile;
  const canonicalLink = PUBLIC_PLAYER_UID_PATTERN.test(uid) ? publicProfileHref(uid) : "";

  const copyLink = async () => {
    if (!visibleView?.profile || !canonicalLink) return;
    setLinkMessage(null);
    try {
      await navigator.clipboard.writeText(canonicalLink);
      setLinkMessage("copied");
    } catch {
      copyFallbackPendingRef.current = true;
      setCopyFallbackKey((key) => key + 1);
      setDetailsOpen(true);
      setLinkMessage("manual");
    }
  };

  const replayOrigin = (fingerprint: string): PublicReplayReturn | null => {
    if (!visibleView?.profile) return null;
    const scrollTop = Math.max(0, Math.floor(profileScrollElement(pageRef.current)?.scrollTop ?? 0));
    return makePublicReplayReturn(uid, visibleView.pageIndex + 1, scrollTop, fingerprint);
  };

  const openPublicReplay = (event: MouseEvent<HTMLAnchorElement>, fingerprint: string, payload: string) => {
    if (event.defaultPrevented || event.button !== 0
      || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
      || event.currentTarget.target) return;
    // Capture scroll at activation: scrolling alone does not rerender the link.
    const origin = replayOrigin(fingerprint);
    if (!origin) return;
    rememberPublicReplayReturnInCurrentHistory(origin);
    event.preventDefault();
    startReplay(() => {
      navigate(publicReplayPath(payload, origin), { state: { publicReplayReturn: origin } });
    });
  };

  return (
    <main className={styles.page} ref={pageRef}>
      <div className={styles.shell}>
        <header className={styles.header}>
          <div className={styles.headerCopy}>
            <p className="uiPageEyebrow">{t.record}</p>
            <h1 className={styles.headerTitle}>{t.publicProfile}</h1>
          </div>
          <nav className={styles.headerActions} aria-label={t.navigation}>
            <LanguagePicker />
            <Link aria-label={t.play} className="uiAction uiActionPrimary" to="/match/local">
              <Icon name="play" />
              <span className="uiActionLabel">{t.play}</span>
            </Link>
            <Link aria-label={t.myProfile} className="uiAction uiActionSecondary" to="/profile">
              <Icon name="profile" />
              <span className="uiActionLabel">{t.myProfile}</span>
            </Link>
            <Link aria-label={t.home} className="uiAction uiActionNeutral" to="/">
              <Icon name="home" />
              <span className="uiActionLabel">{t.home}</span>
            </Link>
          </nav>
        </header>

        {visibleView?.status === "ready" && visibleView.profile ? (
          <div className={styles.content}>
            <aside className={`${styles.playerCard} uiPanel`} aria-label={t.playerDetails}>
              <div className={styles.playerSummary}>
                <div className={styles.identityName}>
                  <p className="uiPageEyebrow">{t.player}</p>
                  <h2 className={styles.playerName} id="public-player-title" tabIndex={-1} title={visibleView.profile.displayName}>
                    {visibleView.profile.displayName}
                  </h2>
                </div>
                <p className={styles.sharedCount}>
                  {countLabel.before} <strong>{sharedGameCount}</strong> {countLabel.after}
                </p>
                <button aria-label={t.copyProfile} className={`uiAction uiActionNeutral ${styles.copyLink}`}
                  type="button" onClick={() => void copyLink()}>
                  <Icon name="copy" />
                  <span className="uiActionLabel">{t.copyLink}</span>
                </button>
                {linkMessage ? <p className={styles.linkMessage} role="status" aria-live="polite">{t[linkMessage]}</p> : null}
              </div>

              <details className={styles.profileDetails} open={detailsOpen}
                onToggle={(event) => setDetailsOpen(event.currentTarget.open)}>
                <summary><Icon name="profile" /><span>{t.details}</span></summary>
                <div className={styles.profileDetailsContent}>
                  <section className={styles.profileAddressSection}>
                    <h3 className={styles.detailLabel}>{t.profileLink}</h3>
                    <p className={styles.profileAddress}>
                      <a href={canonicalLink}>{canonicalLink}</a>
                    </p>
                    {linkMessage === "manual" ? (
                      <input
                        aria-label={t.publicLink}
                        className={`uiInput ${styles.copyFallback}`}
                        id="public-profile-link"
                        onFocus={(event) => event.currentTarget.select()}
                        readOnly
                        ref={linkRef}
                        spellCheck={false}
                        value={canonicalLink}
                      />
                    ) : null}
                  </section>
                  <details className={styles.recordNote}>
                    <summary><Icon name="help" /><span>{t.about}</span></summary>
                    <p>
                      {t.selected}
                      {sharedStats && t.statsSummary}
                      {t.notVerified}
                    </p>
                  </details>
                </div>
              </details>
            </aside>

            <section className={`${styles.catalogPanel} uiPanel`} aria-label={t.publicGames}>
              {sharedStats ? (
                <section className={styles.publicStats} aria-label={t.playerStats}>
                  <div className={styles.recordHeader}>
                    <h2 className={styles.sectionTitle}>{t.sharedStats}</h2>
                    <p className={styles.publicStatsDate}>
                      {t.updated} {publicProfileDateLabel(sharedStats.updatedAt, locale, st.noDate)}
                    </p>
                  </div>
                  <dl className={styles.publicStatsGrid}>
                    {([
                      ["games", sharedStats.matches, styles.matches],
                      ["wins", sharedStats.wins, styles.wins],
                      ["losses", sharedStats.losses, styles.losses],
                      ["draws", sharedStats.draws, styles.draws],
                      ["rate", winRateLabel(winRate, locale), styles.rate],
                    ] as const).map(([id, value, tone]) => (
                      <div className={`${styles.publicStatsTile} ${tone}`} key={id}>
                        <dt className={styles.publicStatsLabel}>{st[id]}</dt>
                        <dd className={styles.publicStatsValue}>{value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ) : null}

              <section className={styles.gamesSection} aria-labelledby="public-games-title">
                <div className={styles.gamesHeader}>
                  <div className={styles.gamesHeading}>
                    <h2 className={styles.sectionTitle} id="public-games-title">{t.publishedGames}</h2>
                    <p className={styles.recordSource}>{t.source}</p>
                  </div>
                  <span className={styles.gameCount}>{st.gameCount(sharedGameCount)}</span>
                </div>

                {sharedGameCount === 0 ? (
                  <p className={styles.emptyState}>{t.empty}</p>
                ) : visibleView.pageLoading ? (
                  <p className={styles.emptyState} role="status">{t.loadingGames}</p>
                ) : visibleRows.length ? (
                  <ol className={styles.publicGameList} aria-label={t.pageGames(visibleView.pageIndex + 1)}>
                    {visibleRows.map(({ entry, details }, index) => {
                      const origin = { uid, page: visibleView.pageIndex + 1 };
                      return (
                        <li className={styles.publicGame} key={entry.fingerprint}>
                          <div className={styles.gameThumbnail}><ReplayThumbnail position={details.position} /></div>
                          <span className={`${styles.publicGameResult} ${
                            details.result === "win" ? styles.publicGameResultWin
                              : details.result === "loss" ? styles.publicGameResultLoss
                                : details.result === "draw" ? styles.publicGameResultDraw : ""
                          }`}>
                            <span className="uiSrOnly">{t.result} </span>
                            {details.result ? st[details.result] : t.missing}
                          </span>
                          <div className={styles.gameCopy}>
                            <span className={styles.publicGameTitle} title={entry.title}>{entry.title}</span>
                            <span className={styles.publicGameOpponent} title={details.opponent ?? undefined}>
                              <span className="uiSrOnly">{t.opponent} </span>
                              {details.opponent ? t.versus(details.opponent) : t.missing}
                            </span>
                            {details.position && details.position.opening < details.position.moves.length && (
                              <span className={styles.publicGameMeta}>{g.position(details.position.opening, details.position.moves.length)}</span>
                            )}
                          </div>
                          <div className={styles.gameMetadata}>
                            <span className={`${styles.publicGameMeta} ${styles.gameRule}`}>
                              <span className="uiSrOnly">{t.ruleLabel} </span>
                              {details.rule ? g.variant(details.rule) : t.missing}
                            </span>
                            <span className={`${styles.publicGameMeta} ${styles.gameMoves}`}>
                              <span className="uiSrOnly">{t.moves} </span>
                              {details.moves === null ? t.missing : g.moveCount(details.moves)}
                            </span>
                          </div>
                          {details.canReplay ? (
                            <Link
                              className="uiAction uiActionSecondary"
                              id={publicReplayControlId(entry.fingerprint)}
                              aria-label={t.review(rowTitles[index]!)}
                              title={t.review(entry.title)}
                              onClick={(event) => openPublicReplay(event, entry.fingerprint, entry.payload)}
                              to={publicReplayPath(entry.payload, origin)}
                            >
                              <Icon name="replay" />
                              <span className="uiActionLabel">{t.replay}</span>
                            </Link>
                          ) : (
                            <span className={styles.replayUnavailable}>{t.unavailable}</span>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                ) : visibleView.pageErrorIndex !== null ? null : (
                  <p className={styles.emptyState} role="alert">{t.failedOpen}</p>
                )}

                {pageCount > 1 ? (
                  <div className={styles.pagingControls}>
                    <button
                      className={`uiAction uiActionNeutral ${styles.previousPage}`}
                      type="button"
                      disabled={visibleView.pageIndex === 0 || visibleView.pageLoading}
                      onClick={() => navigate(publicProfilePath(uid, visibleView.pageIndex - 1))}
                    >
                      {t.previous}
                    </button>
                    <span className={styles.pageIndicator} aria-live="polite">
                      {visibleView.pageLoading ? t.loadingPage : t.page(visibleView.pageIndex + 1, pageCount)}
                    </span>
                    <button
                      className={`uiAction uiActionNeutral ${styles.nextPage}`}
                      type="button"
                      disabled={visibleView.pageIndex >= pageCount - 1 || visibleView.pageLoading}
                      onClick={() => navigate(publicProfilePath(uid, visibleView.pageIndex + 1))}
                    >
                      {t.next}
                    </button>
                  </div>
                ) : null}

                {visibleView.pageErrorIndex !== null ? (
                  <div className={styles.pageError} ref={pageErrorRef}>
                    <p role="alert" className={styles.errorText} id="public-page-error">{t.failed}</p>
                    <button className="uiAction uiActionNeutral" type="button"
                      onClick={() => setRetryKey((key) => key + 1)}>
                      {t.reload}
                    </button>
                    <button className="uiAction uiActionNeutral" type="button" ref={retryPageRef}
                      aria-describedby="public-page-error"
                      onClick={() => navigate(publicProfilePath(uid, visibleView.pageErrorIndex!))}>
                      {t.retryPage}
                    </button>
                  </div>
                ) : null}
              </section>
            </section>
          </div>
        ) : (
          <div className={styles.content}>
            <section className={`${styles.playerCard} uiPanel`} aria-label={t.playerDetails}>
              <div className={styles.playerSummary}>
                <h2 className={styles.playerName} id="public-player-title" tabIndex={-1}>
                  {loadingProfile ? t.loadingProfile : profileChanged ? t.profileChanged : t.profileOff}
                </h2>
                {!profileChanged && (
                  <p className={styles.sharedCount}>{loadingProfile ? t.gamesLoading : t.gamesUnavailable}</p>
                )}
              </div>
            </section>
            <section className={`${styles.catalogPanel} uiPanel`} aria-label={t.publicGames}>
              <h2 className={styles.sectionTitle}>{t.publishedGames}</h2>
              <p className={styles.mutedText} role={visibleView?.status === "error" ? "alert" : "status"}>
                {visibleView?.message ? t[visibleView.message] : t.loadingDetails}
              </p>
              {canonicalLink && <button
                ref={reloadRef}
                className="uiAction uiActionSecondary"
                type="button"
                disabled={loadingProfile}
                onClick={() => setRetryKey((key) => key + 1)}
              >
                {retryLabel}
              </button>}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
