import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useStore } from "zustand";

import { cloudAuthStore } from "../cloud/auth_store";
import {
  loadCatalogPage,
  loadPublicProfile,
  saveCatalogPage,
  setPublicProfile,
  setPublicProfileStats,
  type PublicCatalogPageSnapshot,
  type PublicProfileSnapshot,
  type PublicProfileStatsCounters,
} from "../cloud/sharing_public";
import { playerWinRate, type PlayerStats } from "../profile/player_stats";
import { localProfileStore } from "../profile/local_profile_store";
import { type SavedMatchV2 } from "../match/saved_match";
import { replayRowTitles } from "../replay/local_replay";
import { replayPlayerName } from "../replay/local_replay";
import { publishReplaySide } from "../replay/publish_replay_eligibility";
import { profileRecordScroller } from "./profile_scroll";
import { publicProfileDateLabel } from "./public_catalog";
import { myGamesPublishIntentFromState, myGamesReturnFromState, publicationTargetFromState } from "./my_games_navigation";
import { Icon } from "../ui/Icon";

import styles from "./SharingPanels.module.css";

interface OwnerSnapshot {
  uid: string;
  profile: PublicProfileSnapshot | null;
  pages: (PublicCatalogPageSnapshot | null)[] | null;
}

const PUBLIC_PAGE_IDS = [0, 1, 2, 3] as const;

function emptyCatalogPagesAfterVisibilityChange(
  uid: string,
  generation: number,
  updatedAt: string,
  priorPages: (PublicCatalogPageSnapshot | null)[] | null,
): PublicCatalogPageSnapshot[] {
  return PUBLIC_PAGE_IDS.map((pageId) => {
    const prior = priorPages?.[pageId] ?? null;
    return {
      uid,
      pageId,
      generation,
      revision: prior ? prior.revision + 1 : 1,
      entries: [],
      updatedAt,
    };
  });
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function publicProfileHref(uid: string): string {
  const url = new URL(`${import.meta.env.BASE_URL}player/`, window.location.origin);
  url.searchParams.set("id", uid);
  return url.href;
}

function snapshotMarkersValid(
  uid: string,
  profile: PublicProfileSnapshot | null,
  pages: (PublicCatalogPageSnapshot | null)[] | null,
): boolean {
  if (!pages || pages.length !== 4) return false;
  if (!profile) return pages.every((page) => page === null);
  return pages.every((page, pageId) => (
    page !== null
    && page.uid === uid
    && page.pageId === pageId
    && page.generation === profile.generation
    && (profile.catalogPageCounts === null || page.entries.length === profile.catalogPageCounts[pageId])
  ));
}

function catalogReady(profile: PublicProfileSnapshot | null, pages: (PublicCatalogPageSnapshot | null)[] | null): boolean {
  return Boolean(profile?.enabled && pages?.length === 4 && pages.every((page) => page !== null));
}

interface PublishedReplayEditReturn {
  fingerprint: string;
  pageId: number;
  scrollTop: number;
}

function publishedReplayEditReturnFromState(value: unknown): PublishedReplayEditReturn | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const origin = (value as Record<string, unknown>).publishedReplayEditReturn;
  if (typeof origin !== "object" || origin === null || Array.isArray(origin)) return null;
  const record = origin as Record<string, unknown>;
  if (typeof record.fingerprint !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(record.fingerprint)
    || !Number.isInteger(record.pageId) || (record.pageId as number) < 0 || (record.pageId as number) > 3
    || !Number.isInteger(record.scrollTop) || (record.scrollTop as number) < 0 || (record.scrollTop as number) > 1_000_000) return null;
  return {
    fingerprint: record.fingerprint,
    pageId: record.pageId as number,
    scrollTop: record.scrollTop as number,
  };
}

export function PublicProfileManager({
  stats,
  statsReady,
  statsBlocker,
  history = [],
  historyLoading = false,
}: {
  stats: PlayerStats;
  statsReady: boolean;
  statsBlocker: string;
  history?: readonly SavedMatchV2[];
  historyLoading?: boolean;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const auth = useStore(cloudAuthStore);
  const localProfile = useStore(localProfileStore, (state) => state.profile);
  const uid = auth.status === "signed_in" ? auth.user?.uid ?? null : null;
  const setupIntent = myGamesPublishIntentFromState(location.state);
  const setupMatch = setupIntent && setupIntent.uid === uid ? history.find((match) => match.id === setupIntent.matchId) : undefined;
  const setupSide = setupMatch ? publishReplaySide(setupMatch, uid, localProfile?.id ?? null, setupMatch.id.startsWith("portable-")) : null;
  const invalidSetup = Boolean(setupIntent && auth.status !== "loading"
    && (setupIntent.uid !== uid || (setupMatch ? !setupSide : !historyLoading)));
  const mayManage = !setupIntent || Boolean(setupSide);
  const historyReturn = myGamesReturnFromState(location.state, uid);
  const [snapshot, setSnapshot] = useState<OwnerSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [confirmEnable, setConfirmEnable] = useState(false);
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [linkMessage, setLinkMessage] = useState("");
  const linkRef = useRef<HTMLInputElement>(null);
  const managerHeadingRef = useRef<HTMLHeadingElement>(null);
  const setupFocusKey = useRef<string | null>(null);
  const enableTriggerRef = useRef<HTMLButtonElement>(null);
  const enableConfirmRef = useRef<HTMLButtonElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const continuedFocusKey = useRef<string | null>(null);
  const returnEnableFocusRef = useRef(false);
  const latestUidRef = useRef<string | null>(uid);
  latestUidRef.current = uid;
  const requestRef = useRef(0);
  const restoredReturnKeyRef = useRef<string | null>(null);

  const isCurrent = (requestedUid: string, request: number) => (
    latestUidRef.current === requestedUid
    && cloudAuthStore.getState().status === "signed_in"
    && cloudAuthStore.getState().user?.uid === requestedUid
    && requestRef.current === request
  );

  const reload = async (requestedUid = uid) => {
    if (!requestedUid || cloudAuthStore.getState().status !== "signed_in"
      || cloudAuthStore.getState().user?.uid !== requestedUid) return;
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    setNotice(null);
    setLinkMessage("");
    try {
      const [loadedProfile, page0, page1, page2, page3] = await Promise.all([
        loadPublicProfile(requestedUid),
        loadCatalogPage(requestedUid, 0),
        loadCatalogPage(requestedUid, 1),
        loadCatalogPage(requestedUid, 2),
        loadCatalogPage(requestedUid, 3),
      ]);
      if (!isCurrent(requestedUid, request)) return;
      const catalogPages = [page0, page1, page2, page3];
      if (!snapshotMarkersValid(requestedUid, loadedProfile, catalogPages)) {
        throw new Error("Your public profile and published games are out of sync. Reload before making changes.");
      }

      setSnapshot({ uid: requestedUid, profile: loadedProfile, pages: catalogPages });
      setDraftName(loadedProfile?.enabled ? loadedProfile.displayName : localProfile?.displayName ?? "Player");
      setConfirmEnable(false);
      setConfirmDisable(false);
      setNotice(null);
    } catch (loadError) {
      if (isCurrent(requestedUid, request)) setError(errorText(loadError, "The public profile could not be loaded."));
    } finally {
      if (isCurrent(requestedUid, request)) setLoading(false);
    }
  };

  useEffect(() => {
    requestRef.current += 1;
    returnEnableFocusRef.current = false;
    setSnapshot(null);
    setLoading(false);
    setPendingAction(null);
    setError(null);
    setNotice(null);
    setDraftName(localProfile?.displayName ?? "Player");
    setConfirmEnable(false);
    setConfirmDisable(false);
    setLinkMessage("");
    if (uid && mayManage) void reload(uid);
  }, [uid, mayManage]);

  useLayoutEffect(() => {
    if (invalidSetup) navigate("/profile", { replace: true, state: { myGamesFocusTab: true } });
  }, [invalidSetup, navigate]);

  useEffect(() => () => { requestRef.current += 1; }, []);

  useEffect(() => {
    if (confirmEnable) enableConfirmRef.current?.focus();
    else if (returnEnableFocusRef.current) {
      returnEnableFocusRef.current = false;
      enableTriggerRef.current?.focus();
    }
  }, [confirmEnable]);

  const visibleSnapshot = snapshot?.uid === uid ? snapshot : null;
  const profile = visibleSnapshot?.profile ?? null;
  const pages = visibleSnapshot?.pages ?? null;
  const markersValid = snapshotMarkersValid(uid ?? "", profile, pages);
  const readyCatalog = catalogReady(profile, pages);
  const publishedEntries = pages?.flatMap((page) => page?.entries.map((entry) => ({ page, entry })) ?? []) ?? [];
  const rowTitles = replayRowTitles(publishedEntries.map(({ entry }) => entry.title || "published game"));
  const isProfileLoaded = visibleSnapshot !== null && !loading && markersValid;
  const editReturn = publishedReplayEditReturnFromState(location.state);
  const publicationTarget = publicationTargetFromState(location.state, uid);
  const hasValidSetup = Boolean(setupIntent && setupSide);
  const canContinue = Boolean(setupMatch && setupSide && isProfileLoaded && profile?.enabled && pendingAction === null);

  useLayoutEffect(() => {
    if (!hasValidSetup || setupFocusKey.current === location.key) return;
    setupFocusKey.current = location.key;
    managerHeadingRef.current?.focus({ preventScroll: true });
    managerHeadingRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [hasValidSetup, location.key]);

  useLayoutEffect(() => {
    if (!canContinue || continuedFocusKey.current === location.key) return;
    continuedFocusKey.current = location.key;
    continueRef.current?.focus({ preventScroll: true });
    continueRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [canContinue, location.key]);

  useLayoutEffect(() => {
    if ((!editReturn && !publicationTarget) || restoredReturnKeyRef.current === location.key || !isProfileLoaded) return;
    restoredReturnKeyRef.current = location.key;
    const target = publicationTarget ?? editReturn!;
    const rows = Array.from(document.querySelectorAll<HTMLElement>("[data-publication-row]"));
    const matching = rows.filter((candidate) => candidate.dataset.publicationRow === target.fingerprint);
    const row = matching.find((candidate) => candidate.dataset.publicationPage === String(target.pageId))
      ?? (publicationTarget ? matching[0] : undefined) ?? null;
    const editButton = row?.querySelector<HTMLElement>("[data-publication-edit]") ?? null;
    const scroller = profileRecordScroller(row);
    if (scroller && editReturn && !publicationTarget) scroller.scrollTop = row ? editReturn.scrollTop : 0;
    if (editButton) {
      editButton.focus({ preventScroll: true });
      editButton.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    } else {
      const heading = document.getElementById("public-games-title") ?? document.getElementById("public-profile-manager-title");
      heading?.focus({ preventScroll: true });
      if (publicationTarget) heading?.scrollIntoView?.({ block: "nearest" });
    }
  }, [editReturn, isProfileLoaded, location.key, publicationTarget]);

  const saveName = async () => {
    if (!uid || !profile?.enabled || !markersValid) return;
    const request = ++requestRef.current;
    setPendingAction("name");
    setError(null);
    setNotice(null);
    try {
      const updated = await setPublicProfile(uid, draftName, true, profile.revision);
      if (!isCurrent(uid, request)) return;
      setSnapshot((current) => current?.uid === uid ? { ...current, profile: updated } : current);
      setDraftName(updated.displayName);
      setNotice("Public name saved.");
    } catch (saveError) {
      if (isCurrent(uid, request)) setError(errorText(saveError, "The public name could not be saved."));
    } finally {
      if (isCurrent(uid, request)) setPendingAction(null);
    }
  };

  const enableProfile = async () => {
    if (!uid || !markersValid || !confirmEnable || profile?.enabled || pendingAction !== null) return;
    const request = ++requestRef.current;
    setPendingAction("enable");
    setError(null);
    setNotice(null);
    try {
      const updated = await setPublicProfile(uid, draftName, true, profile?.revision ?? null);
      if (!isCurrent(uid, request)) return;
      setSnapshot({
        uid,
        profile: updated,
        pages: emptyCatalogPagesAfterVisibilityChange(uid, updated.generation, updated.updatedAt, pages),
      });
      setDraftName(updated.displayName);
      setConfirmEnable(false);
      setNotice("Your name is public. No games published yet. Statistics are off.");
    } catch (enableError) {
      if (isCurrent(uid, request)) setError(errorText(enableError, "The public profile could not be enabled."));
    } finally {
      if (isCurrent(uid, request)) setPendingAction(null);
    }
  };

  const disableProfile = async () => {
    if (!uid || !profile?.enabled || !confirmDisable || !markersValid) return;
    const request = ++requestRef.current;
    setPendingAction("disable");
    setError(null);
    setNotice(null);
    try {
      const updated = await setPublicProfile(uid, "", false, profile.revision);
      if (!isCurrent(uid, request)) return;
      setSnapshot({
        uid,
        profile: updated,
        pages: emptyCatalogPagesAfterVisibilityChange(uid, updated.generation, updated.updatedAt, pages),
      });
      setConfirmDisable(false);
      setNotice("Public profile disabled. Your listings and public statistics were removed.");
    } catch (disableError) {
      if (isCurrent(uid, request)) setError(errorText(disableError, "The public profile could not be disabled."));
    } finally {
      if (isCurrent(uid, request)) setPendingAction(null);
    }
  };

  const setStatsSharing = async (share: boolean) => {
    if (!uid || !profile?.enabled || !markersValid || pendingAction !== null) return;
    if (share && !statsReady) {
      setError(statsBlocker);
      return;
    }
    const request = ++requestRef.current;
    setPendingAction(share ? "share-stats" : "remove-stats");
    setError(null);
    setNotice(null);
    try {
      const counters: PublicProfileStatsCounters | null = share ? stats : null;
      const updated = await setPublicProfileStats(uid, counters, profile.revision);
      if (!isCurrent(uid, request)) return;
      setSnapshot((current) => current?.uid === uid ? { ...current, profile: updated } : current);
      setNotice(share ? "Your game totals are now public." : "Public statistics removed.");
    } catch (statsError) {
      if (isCurrent(uid, request)) setError(errorText(statsError, "Public statistics could not be updated. Reload before retrying."));
    } finally {
      if (isCurrent(uid, request)) setPendingAction(null);
    }
  };

  const copyLink = async () => {
    if (!uid || !profile?.enabled) return;
    const url = publicProfileHref(uid);
    try {
      await navigator.clipboard.writeText(url);
      setLinkMessage("Public profile link copied.");
    } catch {
      linkRef.current?.focus();
      linkRef.current?.select();
      setLinkMessage("Copy the selected profile link.");
    }
  };

  const unpublish = async (page: PublicCatalogPageSnapshot, fingerprint: string) => {
    if (!uid || !profile?.enabled || !markersValid) return;
    const request = ++requestRef.current;
    setPendingAction(fingerprint);
    setError(null);
    setNotice(null);
    try {
      const updated = await saveCatalogPage(
        uid,
        page.pageId,
        page.entries.filter((entry) => entry.fingerprint !== fingerprint),
        profile.revision,
        profile.generation,
        page.revision,
      );
      if (!isCurrent(uid, request)) return;
      setSnapshot((current) => current?.uid === uid && current.pages
        ? {
          ...current,
          profile: updated.profile,
          pages: current.pages.map((candidate) => candidate?.pageId === updated.page.pageId ? updated.page : candidate),
        }
        : current);
      setNotice("Listing removed from your profile.");
    } catch (unpublishError) {
      if (isCurrent(uid, request)) setError(errorText(unpublishError, "We couldn’t remove this listing."));
    } finally {
      if (isCurrent(uid, request)) setPendingAction(null);
    }
  };

  const editPublishedReplay = (page: PublicCatalogPageSnapshot, fingerprint: string, trigger: HTMLElement) => {
    const scrollTop = Math.max(0, Math.min(1_000_000, Math.floor(profileRecordScroller(trigger)?.scrollTop ?? 0)));
    const returnState: PublishedReplayEditReturn = { fingerprint, pageId: page.pageId, scrollTop };
    navigate(`/replay/published-edit-${fingerprint}?page=${page.pageId}`, {
      state: { publishedReplayEditReturn: returnState },
    });
  };

  const sharedStats = profile?.sharedStats ?? null;
  const winRate = sharedStats ? playerWinRate(sharedStats) : null;
  const setupDate = setupMatch ? new Date(setupMatch.saved_at).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }) : "";
  const setupOpponent = setupMatch && setupSide ? replayPlayerName(
    setupSide === "black" ? setupMatch.player_white : setupMatch.player_black,
    localProfile?.displayName ?? "Player",
  ) : "";
  const backFromSetup = () => {
    if (setupMatch && setupSide && setupIntent?.inspectMove !== undefined) {
      navigate(`/replay/${encodeURIComponent(setupMatch.id)}`, { replace: true, state: {
        myGamesInspectTarget: setupIntent,
        myGamesReplayReturn: historyReturn,
      } });
    } else navigate("/profile", { replace: true, state: { myGamesReplayReturn: historyReturn, myGamesFocusTab: !historyReturn } });
  };

  return (
    <section className={`${styles.manager} uiPanel`} aria-labelledby="public-profile-manager-title">
      <div className={styles.managerHeader}>
        <div>
          <p className="uiPageEyebrow">Optional sharing{uid && !isProfileLoaded ? "" : profile?.enabled ? " · On" : " · Off"}</p>
          <h2 className={styles.sectionTitle} id="public-profile-manager-title" ref={managerHeadingRef} tabIndex={-1}>Public profile</h2>
        </div>
        {uid && <button className="uiAction uiActionNeutral" type="button" aria-label={loading ? "Loading profile" : "Reload public profile"}
          disabled={!mayManage || loading || pendingAction !== null} onClick={() => void reload(uid)}>
          <Icon name="reset" /><span className="uiActionLabel">{loading ? "Loading" : "Reload"}</span>
        </button>}
      </div>

      {!uid ? (
        <p className={styles.mutedText}>
          Sign in to manage a public profile. You choose whether to make your name public, publish games or share statistics.
        </p>
      ) : (
        <div className={styles.managerBody}>
          {loading && <p className={styles.mutedText} role="status">Loading your public profile.</p>}
          {!mayManage && !invalidSetup && <p className={styles.mutedText} role="status">Checking your games…</p>}
          {error && <p className={styles.errorText} role="alert">{error}</p>}
          {notice && <p className={styles.successText} role="status">{notice}</p>}
          {linkMessage && <p className={styles.mutedText} role="status">{linkMessage}</p>}

          {setupMatch && setupSide && <section className={`${styles.settingRow} ${styles.publishContinuation}`} aria-label="Continue publishing">
            <div className={styles.settingCopy}>
              <p className={styles.settingLabel}>Publishing this game</p>
              <p className={styles.settingHint}>vs {setupOpponent} · {setupDate}</p>
            </div>
            <div className={styles.settingControls}>
              {canContinue && <button ref={continueRef} className="uiAction uiActionSecondary" type="button" onClick={() => {
                if (cloudAuthStore.getState().status !== "signed_in" || cloudAuthStore.getState().user?.uid !== setupIntent?.uid) return;
                navigate(`/replay/${encodeURIComponent(setupMatch.id)}`, { replace: true, state: {
                  myGamesPublishIntent: setupIntent,
                  myGamesReplayReturn: historyReturn,
                } });
              }}><Icon name="publish" />Continue publishing this game</button>}
              <button className="uiAction uiActionNeutral" type="button" disabled={pendingAction !== null} onClick={backFromSetup}>
                <Icon name="back" />{setupIntent?.inspectMove === undefined ? "Back to My games" : "Back to replay"}
              </button>
            </div>
          </section>}

          {isProfileLoaded ? (
            <>
              <section className={styles.settingsSection} aria-labelledby="public-identity-title">
                <h3 className="uiSectionLabel" id="public-identity-title">Identity</h3>
                <div className={styles.settingRow}>
                  <div className={styles.settingCopy}>
                    <label className={styles.settingLabel} htmlFor="public-name">{profile?.enabled ? "Public name" : "Choose your public name"}</label>
                    <p className={styles.settingHint}>{profile?.enabled ? "Anyone with your profile link can see this name." : "If you turn on your profile, anyone with the link can see this name."}</p>
                  </div>
                  <div className={styles.settingControls}>
                    <input id="public-name" className="uiInput" maxLength={160} value={draftName}
                      onChange={(event) => { setDraftName(Array.from(event.target.value).slice(0, 80).join("")); setConfirmEnable(false); }} />
                    {profile?.enabled && <button className="uiAction uiActionPrimary" type="button"
                      disabled={pendingAction !== null || draftName.trim() === profile.displayName}
                      onClick={() => void saveName()}>
                      <Icon name="save" />{pendingAction === "name" ? "Saving name" : "Save public name"}
                    </button>}
                  </div>
                </div>
                {profile?.enabled ? <div className={styles.settingRow}>
                  <div className={styles.settingCopy}>
                    <label className={styles.settingLabel} htmlFor="public-profile-link">Profile link</label>
                    <p className={styles.settingHint}>Your public page and published games.</p>
                  </div>
                  <div className={styles.settingControls}>
                    <input id="public-profile-link" aria-label="Public profile link" ref={linkRef} className={`uiInput ${styles.profileLink}`} readOnly value={publicProfileHref(uid)} />
                    <div className={styles.managerActions}>
                      <button className="uiAction uiActionNeutral" type="button" onClick={() => void copyLink()}>
                        <Icon name="copy" />Copy link
                      </button>
                      <a className="uiAction uiActionSecondary" href={publicProfileHref(uid)}>
                        <Icon name="profile" />View public profile
                      </a>
                    </div>
                  </div>
                </div> : <div className={styles.settingRow}>
                  <div className={styles.settingCopy}>
                    <p className={styles.settingLabel}>Visibility</p>
                    <p className={styles.settingHint}>Your name becomes public first. You choose which games to publish. Statistics start off.</p>
                  </div>
                  <div className={styles.settingControls}>
                    {!confirmEnable ? (
                      <button ref={enableTriggerRef} className="uiAction uiActionPrimary" type="button"
                        disabled={pendingAction !== null || !draftName.trim()} onClick={() => { setError(null); setNotice(null); setConfirmEnable(true); }}>
                        <Icon name="profile" />Enable public profile
                      </button>
                    ) : (
                      <div className={`${styles.confirmPanel} ${styles.enableConfirm}`} role="group" aria-label="Enable public profile confirmation">
                        <p>Make <strong>{draftName.trim()}</strong> public? Games and statistics stay private until you choose to share them.</p>
                        <div className={styles.managerActions}>
                          <button ref={enableConfirmRef} className="uiAction uiActionPrimary" type="button" disabled={pendingAction !== null}
                            onClick={() => void enableProfile()}>
                            <Icon name="profile" />{pendingAction === "enable" ? "Enabling public profile" : "Confirm enable"}
                          </button>
                          <button aria-label="Cancel enable" className="uiAction uiActionNeutral" type="button" disabled={pendingAction !== null}
                            onClick={() => { returnEnableFocusRef.current = true; setConfirmEnable(false); }}>Cancel</button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>}
              </section>

              {profile?.enabled && <>
                <section className={styles.settingsSection} aria-labelledby="public-stats-title">
                  <h3 className="uiSectionLabel" id="public-stats-title">Public statistics</h3>
                  <div className={styles.settingRow}>
                    <div className={styles.settingCopy}>
                      <p className={styles.settingLabel}>Share My games statistics</p>
                      <p className={styles.settingHint}>On publishes today’s totals for all of My games. To include new games, choose Update public stats. Off removes the summary.</p>
                    </div>
                    <div className={styles.settingControls}>
                      <div className={styles.statsVisibility} role="group" aria-label="Share My games statistics publicly">
                        <button className={sharedStats === null ? "uiSegment uiSegmentActive" : "uiSegment"}
                          type="button" aria-pressed={sharedStats === null} disabled={pendingAction !== null}
                          onClick={() => { if (sharedStats !== null) void setStatsSharing(false); }}>Off</button>
                        <button className={sharedStats !== null ? "uiSegment uiSegmentActive" : "uiSegment"}
                          type="button" aria-pressed={sharedStats !== null} disabled={pendingAction !== null || !statsReady}
                          onClick={() => { if (sharedStats === null) void setStatsSharing(true); }}>On</button>
                      </div>
                      {!statsReady && <p className={styles.settingHint}>{statsBlocker}</p>}
                      {sharedStats && <>
                        <div className={`${styles.publicStatsGrid} ${styles.managerStatsGrid}`} role="group" aria-label="Published statistics snapshot">
                          {([
                            ["Games", sharedStats.matches], ["Wins", sharedStats.wins],
                            ["Losses", sharedStats.losses], ["Draws", sharedStats.draws],
                            ["Win rate", winRate === null ? "—" : `${(winRate * 100).toFixed(1)}%`],
                          ] as const).map(([label, value]) => <div className={styles.publicStatsTile} key={label}>
                            <span className={styles.publicStatsValue}>{value}</span>
                            <span className={styles.publicStatsLabel}>{label}</span>
                          </div>)}
                        </div>
                        <p className={styles.publicStatsDate}>Published {publicProfileDateLabel(sharedStats.updatedAt)}</p>
                        <button className="uiAction uiActionSecondary" type="button" disabled={pendingAction !== null || !statsReady}
                          onClick={() => void setStatsSharing(true)}>
                          <Icon name="reset" />{pendingAction === "share-stats" ? "Updating public stats" : "Update public stats"}
                        </button>
                      </>}
                    </div>
                  </div>
                </section>

                <section className={styles.settingsSection} aria-labelledby="public-games-title">
                  <h3 className="uiSectionLabel" id="public-games-title" tabIndex={-1}>Published games</h3>
                  <div className={styles.settingRow}>
                    <div className={styles.settingCopy}>
                      <p className={styles.settingLabel}>{publishedEntries.length} / 32 games</p>
                      <p className={styles.settingHint}>Unpublishing removes the listing from your profile. It doesn’t delete the game or break existing replay links.</p>
                    </div>
                    <div className={styles.settingControls}>
                      <button className="uiAction uiActionSecondary" type="button" onClick={() => navigate("/profile", { state: { myGamesChooserUid: uid } })}>
                        <Icon name="publish" />Publish a game
                      </button>
                      {readyCatalog ? publishedEntries.length ? <ul className={styles.publicationList}>
                        {publishedEntries.map(({ page, entry }, index) => page ? <li className={styles.publicationRow} key={entry.fingerprint}
                          data-publication-page={page.pageId} data-publication-row={entry.fingerprint}>
                          <span>{entry.title}</span>
                          <button className="uiAction uiActionSecondary" type="button" disabled={pendingAction !== null}
                            aria-label={`Edit ${rowTitles[index]}`} data-publication-edit
                            onClick={(event) => editPublishedReplay(page, entry.fingerprint, event.currentTarget)}>
                            <Icon name="settings" />Edit
                          </button>
                          <button className="uiAction uiActionDanger" type="button" disabled={pendingAction !== null}
                            aria-label={`${pendingAction === entry.fingerprint ? "Removing" : "Unpublish"} ${rowTitles[index]}`}
                            onClick={() => void unpublish(page, entry.fingerprint)}>
                            <Icon name="minus" />{pendingAction === entry.fingerprint ? "Removing" : "Unpublish"}
                          </button>
                        </li> : null)}
                      </ul> : <p className={styles.emptyState}>No games published yet.</p>
                        : <p className={styles.settingHint}>Reload your public profile to manage your published games.</p>}
                    </div>
                  </div>
                </section>

                <section className={styles.settingsSection} aria-labelledby="public-visibility-title">
                  <h3 className="uiSectionLabel" id="public-visibility-title">Visibility</h3>
                  <div className={styles.settingRow}>
                    <div className={styles.settingCopy}>
                      <p className={styles.settingLabel}>Disable public profile</p>
                      <p className={styles.settingHint}>Hides your profile and removes public statistics and listings.</p>
                    </div>
                    <div className={styles.settingControls}>
                      {!confirmDisable ? <button className="uiAction uiActionDanger" type="button" disabled={pendingAction !== null}
                        onClick={() => setConfirmDisable(true)}>Disable public profile</button> : <div className={styles.confirmPanel}>
                        <p>Hide your profile and remove all listings and public statistics? If you turn it back on, it starts empty. Existing replay links still work.</p>
                        <div className={styles.managerActions}>
                          <button className="uiAction uiActionDanger" type="button" disabled={pendingAction !== null}
                            onClick={() => void disableProfile()}>{pendingAction === "disable" ? "Disabling profile" : "Confirm disable"}</button>
                          <button className="uiAction uiActionNeutral" type="button" disabled={pendingAction !== null}
                            onClick={() => setConfirmDisable(false)}>Keep profile enabled</button>
                        </div>
                      </div>}
                    </div>
                  </div>
                </section>
              </>}
            </>
          ) : !loading && !error ? <p className={styles.mutedText}>Public profile data is not ready yet. Reload to try again.</p> : null}
        </div>
      )}
    </section>
  );
}
