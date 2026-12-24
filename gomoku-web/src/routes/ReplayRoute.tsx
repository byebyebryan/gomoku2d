import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useStore } from "zustand";

import { LanguagePicker, useLanguageId, useMessages } from "../i18n/Language";
import { replay } from "../i18n/replay";
import { useDocumentTitle } from "../app/useDocumentTitle";
import { buildReplayBoardModel } from "../board/board_model";
import { localProfileStore } from "../profile/local_profile_store";
import { cloudAuthStore } from "../cloud/auth_store";
import {
  buildLocalReplayFrame,
  defaultReplayMoveIndex,
  shouldShowReplaySequenceNumbers,
} from "../replay/local_replay";
import {
  analysisOverlaysForFrame,
  nextReplayMove,
  replayAnalysisStatusSummary,
  replayTimelineAnalysis,
} from "../replay/replay_analysis_overlays";
import { useReplayAnalysis } from "../replay/use_replay_analysis";
import { useReplayMatch } from "../replay/use_replay_match";
import { publishReplaySide } from "../replay/publish_replay_eligibility";
import { useReplayWinningCells } from "../replay/use_replay_winning_cells";
import { Icon } from "../ui/Icon";
import type { SavedMatchV2 } from "../match/saved_match";
import type { PortableReplayV1 } from "../replay/portable_replay";
import { ShareReplayPanel } from "./ShareReplayPanel";
import { SaveReplayButton } from "./ReplayLibraryPanel";
import { StoredReplayRoute } from "./StoredReplayRoute";
import { PublishReplayPanel } from "./PublishReplayPanel";
import { PublishedReplayEditRoute } from "./PublishedReplayEditRoute";
import { ReplayDetailsPanel, type ReplayDetailsBinding, type ReplayDraftState } from "./ReplayDetailsPanel";
import { protectReplayDraftNavigation } from "./replay_draft_navigation";
import { game } from "../i18n/game";
import type { DetailsOutcome } from "../replay/replay_library_actions";
import { publicProfilePath, type PublicReplayReturn } from "./public_player_navigation";
import { myGamesPublishIntentFromState, myGamesReturnFromState } from "./my_games_navigation";
import type { SavedReplayReturn } from "./saved_replay_navigation";
import { sourceReplayMove } from "./source_replay_navigation";
import { useReplayContinuation } from "./use_replay_continuation";
import styles from "./ReplayRoute.module.css";
import {
  ReplayBoardPanel,
  ReplayMatchPanel,
  ReplayPlaybackPanel,
  ReplayStatusPanel,
} from "./ReplayRoutePanels";

const AUTOPLAY_DELAY_MS = 700;
const PUBLISHED_EDIT_PREFIX = "published-edit-";

export function ReplayViewer({ match, localDisplayName, preserveNames = false, initialMoveIndex, source, finishedExample,
  fingerprint, publishEligible, contextLabel, publicReplayReturn, details, privateReplayReturn }: {
  match: SavedMatchV2;
  localDisplayName: string;
  preserveNames?: boolean;
  initialMoveIndex?: number;
  finishedExample?: boolean;
  source?: PortableReplayV1;
  fingerprint?: string;
  publishEligible?: boolean;
  contextLabel?: string;
  publicReplayReturn?: PublicReplayReturn;
  details?: ReplayDetailsBinding;
  privateReplayReturn?: { to: string; state?: { savedReplayReturn: SavedReplayReturn } };
}) {
  const languageId = useLanguageId();
  const t = replay[languageId];
  useDocumentTitle(t.analysis);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const replayFloor = match.undo_floor;
  const settings = useStore(localProfileStore, (state) => state.settings);
  const localProfileId = useStore(localProfileStore, (state) => state.profile?.id ?? null);
  const signedInUid = useStore(cloudAuthStore, (state) => state.status === "signed_in" ? state.user?.uid ?? null : null);
  const ownerPractice = Boolean(preserveNames && publishEligible && source?.practice);
  const canPublish = (publishEligible ?? !preserveNames)
    && Boolean(publishReplaySide(match, signedInUid, localProfileId, ownerPractice));
  const launch = myGamesPublishIntentFromState(location.state);
  const launchAllowed = launch && launch.matchId === match.id && launch.uid === signedInUid && canPublish;
  const origin = myGamesReturnFromState(location.state, signedInUid);
  const historyReturn = origin?.matchId === match.id ? origin : undefined;
  const inspection = myGamesPublishIntentFromState(location.state, "myGamesInspectTarget");
  const inspectionMove = inspection?.matchId === match.id && inspection.uid === signedInUid ? inspection.inspectMove : undefined;
  const returnedMove = sourceReplayMove(location.state, match);
  const focusReplayHeading = returnedMove !== undefined
    || (historyReturn?.action === "inspect" && inspectionMove === undefined && !launch);
  const startMove = Math.min(match.move_count, launchAllowed ? launch.inspectMove ?? match.move_count
    : returnedMove ?? inspectionMove ?? (historyReturn ? match.move_count : initialMoveIndex ?? defaultReplayMoveIndex(match.move_count)));
  const [moveIndex, setMoveIndex] = useState(startMove);
  const [autoplaying, setAutoplaying] = useState(false);
  const [sidebar, setSidebar] = useState<"replay" | "share" | "publish" | "details">(
    launchAllowed ? "publish" : details?.kind === "public" ? "details" : "replay",
  );
  const [publishEntry, setPublishEntry] = useState<{ uid: string; move: number; fromRow: boolean } | null>(
    launchAllowed ? { uid: launch.uid, move: startMove, fromRow: launch.inspectMove === undefined } : null,
  );
  const [detailsNotice, setDetailsNotice] = useState<DetailsOutcome | "detailsSaved" | null>(null);
  const publishOpen = sidebar === "publish" && canPublish && publishEntry?.uid === signedInUid;
  const sidebarOpen = sidebar !== "replay";
  const headingRef = useRef<HTMLHeadingElement>(null);
  const deckRef = useRef<HTMLElement>(null);
  const detailsTriggerRef = useRef<HTMLButtonElement>(null);
  const draftState = useRef<ReplayDraftState | null>(null);
  const shareTriggerRef = useRef<HTMLButtonElement>(null);
  const publishTriggerRef = useRef<HTMLButtonElement>(null);
  const deckScrollRef = useRef(0);
  const previousSidebarRef = useRef(sidebar);
  const { analysisAnnotations, analysisStep } = useReplayAnalysis(match);
  const coreWinningCells = useReplayWinningCells(match, moveIndex);

  useEffect(() => {
    if (focusReplayHeading) headingRef.current?.focus();
  }, [location.key, focusReplayHeading]);

  useEffect(() => {
    setMoveIndex(startMove);
    setAutoplaying(false);
  }, [match.id, startMove]);

  useEffect(() => {
    if (!match || !autoplaying) {
      return undefined;
    }

    if (moveIndex >= match.move_count) {
      setAutoplaying(false);
      return undefined;
    }

    const timer = window.setTimeout(() => {
      setMoveIndex((current) => Math.min(match.move_count, current + 1));
    }, AUTOPLAY_DELAY_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [autoplaying, match, moveIndex]);

  useEffect(() => {
    if (sidebarOpen) {
      if (deckRef.current) deckRef.current.scrollTop = 0;
    } else if (previousSidebarRef.current !== "replay") {
      const trigger = previousSidebarRef.current === "share" ? shareTriggerRef
        : previousSidebarRef.current === "details" ? detailsTriggerRef : publishTriggerRef;
      trigger.current?.focus({ preventScroll: true });
      if (deckRef.current) deckRef.current.scrollTop = deckScrollRef.current;
    }
    previousSidebarRef.current = sidebar;
  }, [sidebar, sidebarOpen]);

  useEffect(() => {
    if (inspectionMove === undefined) return;
    publishTriggerRef.current?.focus({ preventScroll: true });
    publishTriggerRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [inspectionMove]);

  useEffect(() => {
    if (sidebar === "publish" && !publishOpen) {
      setPublishEntry(null);
      setSidebar("replay");
    }
  }, [publishOpen, sidebar]);

  function canLeaveDetails(): boolean {
    if (draftState.current?.saving) return false;
    return !draftState.current?.dirty || window.confirm(t.discard);
  }

  useEffect(() => {
    if (sidebar !== "details") return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!draftState.current?.dirty && !draftState.current?.saving) return;
      event.preventDefault();
      event.returnValue = "";
    };
    const unprotect = protectReplayDraftNavigation(canLeaveDetails);
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      unprotect();
      window.removeEventListener("beforeunload", beforeUnload);
    };
  }, [sidebar, t]);

  const openSidebar = (panel: "share" | "publish" | "details") => {
    if (panel === "publish" && (!canPublish || !signedInUid)) return;
    continuation.cancel();
    if (panel === "publish" && signedInUid) {
      setPublishEntry({ uid: signedInUid, move: frame.moveIndex, fromRow: false });
    }
    deckScrollRef.current = deckRef.current?.scrollTop ?? 0;
    setAutoplaying(false);
    setDetailsNotice(null);
    setSidebar(panel);
  };

  const closePublish = () => {
    if (publishEntry?.fromRow) {
      navigate("/profile", { replace: true, state: { myGamesReplayReturn: historyReturn, myGamesFocusTab: !historyReturn } });
    } else if (publishEntry) {
      setMoveIndex(publishEntry.move);
      setPublishEntry(null);
      setSidebar("replay");
    }
  };

  const manageProfileForPublish = () => {
    if (!publishOpen || !publishEntry) return;
    const { status, user } = cloudAuthStore.getState();
    if (status !== "signed_in" || user?.uid !== publishEntry.uid) return;
    navigate("/profile?tab=public", { replace: true, state: {
      myGamesPublishIntent: {
        uid: publishEntry.uid,
        matchId: match.id,
        ...(publishEntry.fromRow ? {} : { inspectMove: publishEntry.move }),
      },
      myGamesReplayReturn: historyReturn,
    } });
  };

  const frame = buildLocalReplayFrame(match, moveIndex, () => coreWinningCells);
  const analysisSummary = analysisStep?.analysis ?? null;
  const analysisOverlays = analysisOverlaysForFrame(
    analysisAnnotations,
    match,
    frame.moveIndex,
    analysisSummary,
    settings.boardHints.evidence === "on",
  );
  const analysisStatus = replayAnalysisStatusSummary(analysisStep, analysisAnnotations, match, frame, languageId);
  const announceVerdict = !autoplaying && frame.status === "playing"
    && match.status !== "draw" && analysisStatus.detail !== "";
  const timelineAnalysis = replayTimelineAnalysis(analysisAnnotations, match.move_count, analysisSummary);
  const timelineStyle = {
    "--timeline-analyzed-end": timelineAnalysis.analyzedEndPercent ?? "0%",
    "--timeline-analyzed-start": timelineAnalysis.analyzedStartPercent ?? "0%",
    "--timeline-lethal-onset": timelineAnalysis.lethalOnsetPercent ?? "0%",
    "--timeline-lethal-tail-end": timelineAnalysis.lethalTailEndPercent ?? "0%",
    "--timeline-lethal-tail-start": timelineAnalysis.lethalTailStartPercent ?? "0%",
    "--timeline-setup-end": timelineAnalysis.setupEndPercent ?? "0%",
    "--timeline-setup-start": timelineAnalysis.setupStartPercent ?? "0%",
    "--timeline-escape": timelineAnalysis.escapePercent ?? "0%",
  } as React.CSSProperties;
  const replayMovePreview = nextReplayMove(match, frame.moveIndex);
  const mediaMode = searchParams.get("media");
  const localMatchResumePath = mediaMode
    ? `/match/local?media=${encodeURIComponent(mediaMode)}`
    : "/match/local";
  const continuation = useReplayContinuation({
    match,
    moveIndex,
    source,
    fingerprint,
    resumePath: localMatchResumePath,
    returnState: { myGamesReplayReturn: historyReturn, publicReplayReturn, ...privateReplayReturn?.state },
  });
  const boardModel = buildReplayBoardModel({
    analysisOverlays,
    nextReplayMove: replayMovePreview,
    position: {
      cells: frame.cells,
      currentPlayer: frame.currentPlayer,
      lastMove: frame.lastMove,
      moves: frame.moves,
      showSequenceNumbers: shouldShowReplaySequenceNumbers(frame),
      status: frame.status,
    },
    winningCells: frame.winningCells,
  });
  const playbackProps: ComponentProps<typeof ReplayPlaybackPanel> = {
    autoplaying,
    finishedExample: finishedExample && returnedMove === undefined,
    resumeBotLabel: game[languageId].difficulty(settings.botConfig),
    frame,
    match,
    onResume: (resumeSeed) => {
      setAutoplaying(false);
      void continuation.start(resumeSeed);
    },
    replayFloor,
    resumeCurrent: continuation.resumeCurrent,
    resumePending: continuation.pending,
    setAutoplaying,
    setMoveIndex,
    timelineAnalysis,
    timelineStyle,
  };

  if (launch && !launchAllowed) return <Navigate to="/profile" replace state={{ myGamesFocusTab: true }} />;

  return (
    <main className={styles.page} onKeyDown={(event) => {
      if (event.nativeEvent.isComposing || event.keyCode === 229 || event.key !== "Escape" || sidebar !== "replay" || !historyReturn) return;
      event.preventDefault();
      navigate("/profile", { replace: true, state: { myGamesReplayReturn: historyReturn } });
    }} onClickCapture={(event) => {
      if (sidebar !== "details" || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const link = (event.target as Element).closest("a");
      if (link && link.target !== "_blank" && !canLeaveDetails()) {
        event.preventDefault();
        event.stopPropagation();
      }
    }}>
      <header className={`${styles.header} ${publicReplayReturn ? styles.headerWithReturn : ""}`}>
        <div className={styles.headerCopy}>
          <p className="uiPageEyebrow">{contextLabel ?? (preserveNames ? t.shared : t.myGame)}</p>
          <h1 className={styles.title} ref={headingRef} tabIndex={-1}>{t.analysis}</h1>
        </div>
        {publishOpen ? <LanguagePicker /> : <div className={`${styles.headerActions} ${publicReplayReturn ? styles.headerActionsWithReturn : ""}`}>
          <LanguagePicker />
          {publicReplayReturn ? (
            <button
              aria-label={t.backToPublic}
              className={`uiAction uiActionSecondary ${styles.returnAction}`}
              title={t.backToPublic}
              onClick={() => navigate(
                publicProfilePath(publicReplayReturn.uid, publicReplayReturn.page - 1),
                { state: { publicReplayReturn } },
              )}
              type="button"
            >
              <Icon className="uiIconDesktop" name="back" />
              <span className={`uiActionLabel ${styles.returnActionFull}`}>{t.backToPublic}</span>
              <span className={`uiActionLabel ${styles.returnActionCompact}`} aria-hidden="true">{t.returnShort}</span>
            </button>
          ) : null}
          <Link aria-label={privateReplayReturn ? t.savedReplays : publicReplayReturn ? t.myProfile : historyReturn ? t.myGames : t.profile}
            className="uiAction uiActionSecondary" to={privateReplayReturn?.to ?? "/profile"}
            state={privateReplayReturn?.state ?? (historyReturn && { myGamesReplayReturn: historyReturn })}
            onClick={(event) => {
              if (!(details?.kind === "public" && details.onCancel) || event.button !== 0
                || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
              event.preventDefault();
              details.onCancel();
            }}>
            <Icon className="uiIconDesktop" name={historyReturn ? "back" : "profile"} />
            <span className="uiActionLabel">{privateReplayReturn ? t.savedReplays : publicReplayReturn ? t.myProfile : historyReturn ? t.myGames : t.profile}</span>
          </Link>
          <Link aria-label={t.home} className="uiAction uiActionNeutral" to="/">
            <Icon className="uiIconDesktop" name="home" />
            <span className="uiActionLabel">{t.home}</span>
          </Link>
        </div>}
      </header>

      <section className={`${styles.layout} ${sidebarOpen ? styles.layoutSharing : ""}`}>
        <ReplayBoardPanel announcePosition={!autoplaying} model={boardModel} />

        <aside className={`${styles.deck} ${sidebarOpen ? styles.deckSharing : ""}`} ref={deckRef}>
          <div className={styles.replayDeck} hidden={sidebarOpen}>
            <ReplayStatusPanel announce={announceVerdict} detail={analysisStatus.detail} label={analysisStatus.label} />

            <div className="uiDivider" />

            <ReplayMatchPanel frame={frame} localDisplayName={localDisplayName} match={match} preserveNames={preserveNames} />

            <div className="uiDivider" />

            {sidebar !== "details" && <ReplayPlaybackPanel {...playbackProps} />}
            {continuation.error && <section className={styles.deckSection}>
              <p className={styles.contextError} role="alert">{continuation.error}</p>
            </section>}
            <section className={`${styles.deckSection} ${styles.sharingSection}`}>
              {details?.kind === "private" && <button className="uiAction uiActionSecondary" type="button" ref={detailsTriggerRef}
                onClick={() => openSidebar("details")}><Icon name="settings" /><span className="uiActionLabel">{t.editDetails}</span></button>}
              <button className="uiAction uiActionSecondary" type="button" ref={shareTriggerRef}
                onClick={() => openSidebar("share")}><Icon name="share" /><span className="uiActionLabel">{t.shareReplay}</span></button>
              {canPublish && <button className="uiAction uiActionSecondary" type="button" ref={publishTriggerRef}
                onClick={() => openSidebar("publish")}><Icon name="publish" /><span className="uiActionLabel">{t.publishReplay}</span></button>}
              {detailsNotice && <p className={styles.detailsNotice} role="status">{t[detailsNotice]}</p>}
            </section>
            {source && fingerprint && <SaveReplayButton replay={source} fingerprint={fingerprint} moveIndex={frame.moveIndex} />}
          </div>
          {sidebar === "details" && details && <ReplayDetailsPanel binding={details}
            move={frame.moveIndex} total={match.move_count} draftState={draftState}
            playback={<ReplayPlaybackPanel {...playbackProps} selectionOnly />}
            onBack={() => {
              if (!canLeaveDetails()) return;
              setAutoplaying(false);
              if (details.onCancel) details.onCancel();
              else setSidebar("replay");
            }}
            onSaved={(message) => {
              setAutoplaying(false);
              if (details.kind === "private") {
                setDetailsNotice(message ?? "detailsSaved");
                setSidebar("replay");
              }
            }} />}
          <ShareReplayPanel match={match} moveIndex={frame.moveIndex} source={source} open={sidebar === "share"} onClose={() => setSidebar("replay")} />
          {publishOpen && publishEntry && <PublishReplayPanel
            key={`${publishEntry.uid}:${match.id}`} match={match} source={source} moveIndex={frame.moveIndex}
            eligible open onClose={closePublish} entryUid={publishEntry.uid} entryMove={publishEntry.move}
            ownerPractice={ownerPractice} backToMyGames={publishEntry.fromRow}
            playback={<ReplayPlaybackPanel {...playbackProps} selectionOnly />}
            onMoveChange={(move) => { setAutoplaying(false); setMoveIndex(move); }}
            onManageProfile={manageProfileForPublish}
          />}
        </aside>
      </section>
    </main>
  );
}

export function ReplayRoute() {
  const { matchId } = useParams<{ matchId: string }>();
  const location = useLocation();
  const auth = useStore(cloudAuthStore);
  const launch = myGamesPublishIntentFromState(location.state);
  if (launch && auth.status === "loading") return <ReplayUnavailable loading />;
  if (launch && (launch.matchId !== matchId || auth.status !== "signed_in" || auth.user?.uid !== launch.uid)) {
    return <Navigate to="/profile" replace state={{ myGamesFocusTab: true }} />;
  }
  if (matchId?.startsWith(PUBLISHED_EDIT_PREFIX)) {
    return <PublishedReplayEditRoute fingerprint={matchId.slice(PUBLISHED_EDIT_PREFIX.length)} />;
  }
  const key = launch ? location.key : matchId;
  return matchId?.startsWith("portable-") ? <StoredReplayRoute key={key} fingerprint={matchId.slice(9)} /> : <PrivateReplayRoute key={key} matchId={matchId} />;
}

function PrivateReplayRoute({ matchId }: { matchId?: string }) {
  const location = useLocation();
  const { localDisplayName, match, replayMayStillLoad } = useReplayMatch(matchId);
  if (match) return <ReplayViewer key={matchId} match={match} localDisplayName={localDisplayName} />;
  if (!replayMayStillLoad && myGamesPublishIntentFromState(location.state)) {
    return <Navigate to="/profile" replace state={{ myGamesFocusTab: true }} />;
  }
  return <ReplayUnavailable loading={replayMayStillLoad} />;
}

function ReplayUnavailable({ loading }: { loading: boolean }) {
  const t = useMessages(replay);
  useDocumentTitle(loading ? t.loading : t.unavailable);
  return (
    <main className={styles.page}>
      <section className={`${styles.notFound} uiPanel`}>
        <h1 className={styles.title}>{loading ? t.loading : t.unavailable}</h1>
        <p className={styles.notFoundText}>{loading ? t.checking : t.notFound}</p>
        <LanguagePicker />
        <Link className="uiAction uiActionSecondary" to="/profile">{t.profileBack}</Link>
      </section>
    </main>
  );
}
