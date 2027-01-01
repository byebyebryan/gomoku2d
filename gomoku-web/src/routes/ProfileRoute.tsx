import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useStore } from "zustand";

import { LanguagePicker, useMessages, useLocale } from "../i18n/Language";
import { game } from "../i18n/game";
import { stats as statsCopy } from "../i18n/stats";
import type { Locale } from "../i18n/locale";
import { ComposingInput } from "../ui/ComposingInput";
import { profileCopy, type ProfileCopy } from "../i18n/profile";
import { useDocumentTitle } from "../app/useDocumentTitle";
import { cloudAuthStore } from "../cloud/auth_store";
import { cloudHistoryStore } from "../cloud/cloud_history_store";
import { cloudProfileStore } from "../cloud/cloud_profile_store";
import { clearSharingData } from "../cloud/sharing_lifecycle";
import { loadPrivateLibrary, savePrivateLibrary } from "../cloud/sharing_private";
import { replayLibraryStore } from "../replay/replay_library_store";
import { replayLibrarySync } from "../replay/replay_library_sync";
import { cloudPromotionStore } from "../cloud/cloud_promotion_store";
import { publishReplaySide } from "../replay/publish_replay_eligibility";
import { replayHistoryMayStillLoad } from "../replay/use_replay_match";
import {
  savedMatchIsAfterReset,
  savedMatchPlayerForSide,
  type SavedMatchV2,
} from "../match/saved_match";
import { localProfileStore } from "../profile/local_profile_store";
import { createDefaultProfileSettings } from "../profile/profile_settings";
import { useActiveHistory } from "../profile/use_active_history";
import {
  playerSideForMatch as historyLocalSide,
  playerResultForMatch,
  playerStatsFromHistory,
} from "../profile/player_stats";
import { replayPlayerName } from "../replay/local_replay";
import { clearReplayAnalysisCache } from "../replay/replay_analysis_cache";
import { Icon } from "../ui/Icon";
import { ReplayThumbnail } from "./ReplayThumbnail";
import { profileRecordScroller } from "./profile_scroll";
import {
  myGamesControlId,
  myGamesFocusFromState,
  rememberMyGamesReplayReturn,
  type MyGamesReplayReturn,
} from "./my_games_navigation";
import type { ReplayThumbnailPosition } from "../replay/replay_thumbnail";
import styles from "./ProfileRoute.module.css";
import { PublicProfileManager } from "./PublicProfileManager";
import { ReplayLibraryPanel } from "./ReplayLibraryPanel";

interface HistoryIdentity {
  localProfileId?: string | null;
  profileUid?: string | null;
}

type HistorySyncTone = "busy" | "error" | "pending" | "synced";
type ProfileDangerAction = "delete" | "reset";

type ProfileActionIssue = "accountChanged" | "permissionDenied" | "markerFailed" | "markerTemporary"
  | "preflightFailed" | "deviceFailed" | "sharingFailed" | "cleanupFailed";

class ProfileActionAccountChanged extends Error {}
class ProfileActionFailure extends Error {
  constructor(readonly issue: ProfileActionIssue) { super(issue); }
}

function isPermissionDenied(error: unknown): boolean {
  return error instanceof Object && "code" in error
    && (error.code === "permission-denied" || error.code === "firestore/permission-denied");
}

function failureAt(issue: ProfileActionIssue): never {
  throw new ProfileActionFailure(issue);
}

interface HistorySyncStatus {
  label: string;
  tone: HistorySyncTone;
  notice?: string;
}

const HISTORY_VISIBLE_BATCH_SIZE = 16;
const COMPACT_PROFILE_QUERY = "(max-width: 720px), (max-width: 980px) and (max-height: 500px)";

function canPublishHistoryMatch(match: SavedMatchV2, uid: string | null, localProfileId: string | null): boolean {
  const ownerPractice = match.id.startsWith("portable-") && Boolean(match.replay_origin);
  return publishReplaySide(match, uid, localProfileId, ownerPractice) !== null;
}

function compactProfile(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(COMPACT_PROFILE_QUERY).matches;
}

function historyOpponentLabel(
  t: ProfileCopy,
  match: SavedMatchV2,
  identity: HistoryIdentity,
  localDisplayName: string,
): string {
  const localSide = historyLocalSide(match, identity);
  const opponentSide = localSide === "black" ? "white" : localSide === "white" ? "black" : null;
  if (!opponentSide) {
    return t.opponent;
  }

  const opponent = savedMatchPlayerForSide(match, opponentSide);
  return t.versus(replayPlayerName(opponent, localDisplayName));
}

function historyDateLabel(savedAt: string, locale: Locale): string {
  return new Date(savedAt).toLocaleDateString(locale, {
    month: "2-digit",
    day: "2-digit",
    year: "2-digit",
  });
}

function historyTimeLabel(savedAt: string, locale: Locale): string {
  return new Date(savedAt).toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function historySyncStatus(t: ProfileCopy, {
  authStatus,
  hasCloudHistoryLoaded,
  profileHistoryMatchesCache,
  hasGames,
  hasPendingError,
  loadStatus,
  pendingCount,
  profileStatus,
  promotionStatus,
  syncStatus,
}: {
  authStatus: ReturnType<typeof cloudAuthStore.getState>["status"];
  hasCloudHistoryLoaded: boolean;
  profileHistoryMatchesCache: boolean;
  hasGames: boolean;
  hasPendingError: boolean;
  loadStatus: ReturnType<typeof cloudHistoryStore.getState>["loadStatus"];
  pendingCount: number;
  profileStatus: ReturnType<typeof cloudProfileStore.getState>["status"];
  promotionStatus: ReturnType<typeof cloudPromotionStore.getState>["status"];
  syncStatus: ReturnType<typeof cloudHistoryStore.getState>["syncStatus"];
}): HistorySyncStatus | null {
  const loading: HistorySyncStatus = {
    label: t.checkingGames,
    tone: "busy",
    notice: hasGames
      ? t.checkingLocal
      : t.loadingGames,
  };
  if (authStatus === "loading") return loading;
  if (authStatus !== "signed_in") return null;

  if (profileStatus === "error" && loadStatus === "ready" && hasCloudHistoryLoaded) {
    return {
      label: t.checkFailed,
      tone: "error",
      notice: hasGames
        ? t.checkLocal
        : t.checkRetry,
    };
  }
  if (profileStatus === "error" || loadStatus === "error") {
    return {
      label: t.loadFailed,
      tone: "error",
      notice: hasGames
        ? t.loadLocal
        : t.loadRetry,
    };
  }
  if (profileStatus !== "ready" || loadStatus !== "ready" || !hasCloudHistoryLoaded) return loading;

  // Queued games can displace older replays from a full cache until sync finishes.
  const notice = profileHistoryMatchesCache ? undefined : t.noTotals;
  if (syncStatus === "syncing" || promotionStatus === "promoting") {
    return { label: t.syncing, tone: "busy", notice };
  }
  if (promotionStatus === "error" || hasPendingError || (syncStatus === "error" && pendingCount > 0)) {
    return { label: t.syncFailed, tone: "error", notice };
  }
  if (pendingCount > 0) {
    return { label: t.waiting, tone: "pending", notice };
  }
  if (!profileHistoryMatchesCache) {
    return {
      label: t.outdated,
      tone: "pending",
      notice: t.different,
    };
  }
  return { label: syncStatus === "error" ? t.loaded : t.synced, tone: "synced" };
}

function cloudStateLabel(
  t: ProfileCopy,
  authStatus: ReturnType<typeof cloudAuthStore.getState>["status"],
  profileStatus: ReturnType<typeof cloudProfileStore.getState>["status"],
): string {
  if (authStatus === "unconfigured") {
    return t.local;
  }

  if (authStatus === "loading" || profileStatus === "loading") {
    return t.checking;
  }

  if (authStatus === "signed_in" && profileStatus === "ready") {
    return t.cloud;
  }

  if (authStatus === "error" || profileStatus === "error") {
    return t.error;
  }

  return t.local;
}

function cloudCopyText(t: ProfileCopy, {
  authStatus,
  hasCloudIdentity,
  promotionStatus,
  profileStatus,
}: {
  authStatus: ReturnType<typeof cloudAuthStore.getState>["status"];
  hasCloudIdentity: boolean;
  promotionStatus: ReturnType<typeof cloudPromotionStore.getState>["status"];
  profileStatus: ReturnType<typeof cloudProfileStore.getState>["status"];
}): string {
  if (authStatus === "unconfigured") return t.offline;
  if (authStatus === "loading") return t.checkingAccount;
  if (authStatus === "error") return t.signInUnavailable;
  if (authStatus !== "signed_in") return t.signInPrompt;
  if (profileStatus === "error") return t.settingsError;
  if (!hasCloudIdentity || profileStatus !== "ready") return t.loadingProfile;
  if (promotionStatus === "promoting") return t.uploading;
  if (promotionStatus === "error") return t.uploadFailed;
  return t.enabled;
}

function cloudTitleText(t: ProfileCopy, {
  authStatus,
}: {
  authStatus: ReturnType<typeof cloudAuthStore.getState>["status"];
}): string {
  if (authStatus === "unconfigured") {
    return t.localProfile;
  }

  if (authStatus === "loading") {
    return t.checkingAuth;
  }

  if (authStatus === "signed_in") {
    return t.cloudProfile;
  }

  if (authStatus === "error") {
    return t.authIssue;
  }

  return t.cloudProfile;
}

interface HistoryRowProps {
  match: SavedMatchV2;
  localProfileId: string | null;
  uid: string | null;
  localDisplayName: string;
  canPublish: boolean;
  onNavigate: (action: MyGamesReplayReturn["action"], match: SavedMatchV2, control: HTMLButtonElement) => void;
}

const HistoryRow = memo(function HistoryRow({
  match,
  localProfileId,
  uid,
  localDisplayName,
  canPublish,
  onNavigate,
}: HistoryRowProps) {
  const t = useMessages(profileCopy);
  const locale = useLocale();
  const g = useMessages(game);
  const st = useMessages(statsCopy);
  const position = useMemo<ReplayThumbnailPosition>(() => ({
    moves: match.move_cells,
    opening: match.move_count,
  }), [match.move_cells, match.move_count]);
  const identity: HistoryIdentity = { localProfileId, profileUid: uid };
  const localSide = historyLocalSide(match, identity);
  const result = playerResultForMatch(match, identity);
  const opponent = historyOpponentLabel(t, match, identity, localDisplayName);
  const date = historyDateLabel(match.saved_at, locale);
  const time = historyTimeLabel(match.saved_at, locale);
  const played = t.dateTime(date, time);

  return (
    <li className={styles.historyItem} data-match-id={match.id}>
      <div className={styles.historyThumbnail}><ReplayThumbnail position={position} /></div>
      <div className={styles.historySummary}>
        <p
          className={`${styles.historyResult} ${
            result === "win"
              ? styles.historyResultWin
              : result === "loss"
                ? styles.historyResultLoss
                : styles.historyResultDraw
          }`}
        >
          {st[result]}
        </p>
        <p className={styles.historyOpponent}>{opponent}</p>
      </div>
      <div className={styles.historyGame}>
        <div className={styles.historyGameTop}>
          <p className={`${styles.historyField} ${styles.historyStone} ${
            localSide === "black"
              ? styles.historyStoneBlack
              : localSide === "white"
                ? styles.historyStoneWhite
                : ""
          }`}>
            {localSide ? t[localSide] : t.unknown}
          </p>
          <p className={`${styles.historyField} ${styles.historyRule}`}>{g.variant(match.ruleset)}</p>
        </div>
        <p className={`${styles.historyField} ${styles.historyMoves}`}>{t.moveCount(match.move_count)}</p>
      </div>
      <p className={styles.historyPlayed}>
        <span className={styles.historyDate}>{date}</span>
        <span className={styles.historyTime}>{time}</span>
      </p>
      <div className={styles.historyActions}>
        <button
          aria-label={t.inspectGame(opponent, played)}
          className="uiAction uiActionSecondary"
          id={myGamesControlId(match.id, "inspect")}
          onClick={(event) => onNavigate("inspect", match, event.currentTarget)}
          type="button"
        >
          <Icon name="replay" />
          <span className="uiActionLabel">{t.inspect}</span>
        </button>
        {canPublish ? (
          <button
            aria-label={t.publishGame(opponent, played)}
            className="uiAction uiActionNeutral"
            id={myGamesControlId(match.id, "publish")}
            onClick={(event) => onNavigate("publish", match, event.currentTarget)}
            type="button"
          >
            <Icon name="publish" />
            <span className="uiActionLabel">{t.publish}</span>
          </button>
        ) : null}
      </div>
    </li>
  );
});

export function ProfileRoute() {
  const t = useMessages(profileCopy);
  const st = useMessages(statsCopy);
  useDocumentTitle(t.profile);
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const activeTab = requestedTab === "public" || requestedTab === "saved" ? requestedTab : "games";

  const navigate = useNavigate();
  const [confirmingProfileAction, setConfirmingProfileAction] = useState<ProfileDangerAction | null>(null);
  const [profileActionBusy, setProfileActionBusy] = useState(false);
  const [profileActionError, setProfileActionError] = useState<ProfileActionIssue | null>(null);
  const [visibleHistoryCount, setVisibleHistoryCount] = useState(HISTORY_VISIBLE_BATCH_SIZE);
  const [isCompact, setIsCompact] = useState(compactProfile);
  const [accountOpen, setAccountOpen] = useState(() => !compactProfile());
  const activeHistory = useActiveHistory();
  const {
    cloudAuth,
    cloudHistory,
    cloudProfile,
    cloudUserCache,
    hasPendingCloudMatchError,
    history,
    localDisplayName,
    localProfile: profile,
    pendingCloudMatchCount,
    sourceHistory,
  } = activeHistory;
  const uid = cloudAuth.status === "signed_in" ? cloudAuth.user?.uid ?? null : null;
  const localProfileId = profile?.id ?? null;
  const focusRequest = useMemo(() => myGamesFocusFromState(location.state, uid), [location.state, uid]);
  const focusedRouteKey = useRef<string | null>(null);
  const historyLoading = replayHistoryMayStillLoad(activeHistory);
  const cloudPromotion = useStore(cloudPromotionStore, (state) => state);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(COMPACT_PROFILE_QUERY);
    const update = () => {
      setIsCompact(query.matches);
      setAccountOpen(!query.matches);
    };
    update();
    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", update);
      return () => query.removeEventListener("change", update);
    }
    query.addListener(update);
    return () => query.removeListener(update);
  }, []);

  useEffect(() => { setConfirmingProfileAction(null); setProfileActionError(null); }, [cloudAuth.user?.uid]);

  useEffect(() => {
    localProfileStore.getState().ensureLocalProfile();
  }, []);

  useEffect(() => {
    setVisibleHistoryCount(HISTORY_VISIBLE_BATCH_SIZE);
  }, [cloudAuth.status, cloudAuth.user?.uid, profile?.id]);

  const visibleHistory = history.slice(0, visibleHistoryCount);
  const hiddenHistoryCount = Math.max(0, history.length - visibleHistory.length);
  const historyIdentity: HistoryIdentity = {
    localProfileId,
    profileUid: uid,
  };
  const stats = playerStatsFromHistory({
    identity: historyIdentity,
    replayHistory: history,
    sourceHistory,
  });
  const cloudBadge = cloudStateLabel(t, cloudAuth.status, cloudProfile.status);
  const cloudIdentity = cloudProfile.profile ?? null;
  const cloudError = cloudAuth.status === "error" && !cloudAuth.isConfigured ? "checkRetry"
    : cloudAuth.errorMessage ? "authFailed"
    : cloudProfile.errorMessage ? "profileFailed"
      : (cloudPromotion.errorMessage && cloudPromotion.snapshotConflict)
        || (cloudHistory.errorMessage && cloudHistory.snapshotConflict) ? "snapshotConflict"
          : cloudPromotion.errorMessage || cloudHistory.errorMessage ? "historyFailed" : null;
  const cloudText = cloudCopyText(t, {
    authStatus: cloudAuth.status,
    hasCloudIdentity: cloudIdentity?.uid === uid,
    promotionStatus: cloudPromotion.status,
    profileStatus: cloudProfile.status,
  });
  const cloudTitle = cloudTitleText(t, {
    authStatus: cloudAuth.status,
  });
  useEffect(() => {
    if (cloudError || profileActionError) setAccountOpen(true);
  }, [cloudError, profileActionError]);
  const cachedMatchIds = new Set(cloudUserCache?.cachedMatches.map((match) => match.id) ?? []);
  const currentProfileMatchIds = cloudProfile.profile?.matchHistory.replayMatches
    .filter((match) => savedMatchIsAfterReset(match, cloudProfile.profile?.resetAt))
    .map((match) => match.id) ?? [];
  const profileHistoryMatchesCache = currentProfileMatchIds.every((matchId) => cachedMatchIds.has(matchId));
  const historyStatus = historySyncStatus(t, {
    authStatus: cloudAuth.status,
    hasCloudHistoryLoaded: Boolean(cloudUserCache?.loadedAt && cloudProfile.profile?.uid === uid),
    profileHistoryMatchesCache,
    hasGames: history.length > 0,
    hasPendingError: hasPendingCloudMatchError,
    loadStatus: cloudHistory.loadStatus,
    pendingCount: pendingCloudMatchCount,
    profileStatus: cloudProfile.status,
    promotionStatus: cloudPromotion.status,
    syncStatus: cloudHistory.syncStatus,
  });
  const historyStatusClassName = historyStatus
    ? [
      styles.historySyncStatus,
      historyStatus.tone === "busy"
        ? styles.historySyncStatusBusy
        : historyStatus.tone === "error"
          ? styles.historySyncStatusError
          : historyStatus.tone === "pending"
            ? styles.historySyncStatusPending
            : styles.historySyncStatusSynced,
    ].join(" ")
    : "";
  const signedIn = cloudAuth.status === "signed_in" && Boolean(cloudAuth.user);
  const statsReady = Boolean(
    signedIn
    && cloudProfile.status === "ready"
    && cloudProfile.profile?.uid === cloudAuth.user?.uid
    && cloudHistory.loadStatus === "ready"
    && cloudUserCache?.loadedAt
    && profileHistoryMatchesCache
    && cloudHistory.syncStatus !== "syncing"
    && cloudHistory.syncStatus !== "error"
    && pendingCloudMatchCount === 0
    && !hasPendingCloudMatchError
    && cloudPromotion.status !== "promoting"
    && cloudPromotion.status !== "error",
  );
  const statsBlocker = !signedIn
    ? t.signInForStats
    : cloudProfile.status === "error" || cloudHistory.loadStatus === "error"
      ? t.checkStats
      : cloudPromotion.status === "error" || cloudHistory.syncStatus === "error" || hasPendingCloudMatchError
        ? t.networkStats
        : cloudPromotion.status === "promoting" || cloudHistory.syncStatus === "syncing" || pendingCloudMatchCount > 0
          ? t.waitSync
          : cloudProfile.status === "ready" && cloudHistory.loadStatus === "ready" && !profileHistoryMatchesCache
            ? t.outdatedStats
            : t.waitLoad;

  const navigateFromHistory = useCallback((
    action: MyGamesReplayReturn["action"],
    match: SavedMatchV2,
    control: HTMLButtonElement,
  ): void => {
    const currentAuth = cloudAuthStore.getState();
    const currentUid = currentAuth.status === "signed_in" ? currentAuth.user?.uid ?? null : null;
    if (action === "publish" && (
      !uid
      || currentUid !== uid
      || !canPublishHistoryMatch(match, uid, localProfileId)
    )) return;

    const origin: MyGamesReplayReturn = {
      uid,
      matchId: match.id,
      action,
      visible: visibleHistoryCount,
      scrollTop: Math.max(0, profileRecordScroller(control)?.scrollTop ?? 0),
    };
    rememberMyGamesReplayReturn(origin);
    navigate(`/replay/${match.id}`, {
      state: {
        myGamesReplayReturn: origin,
        ...(action === "publish" && uid
          ? { myGamesPublishIntent: { uid, matchId: match.id } }
          : {}),
      },
    });
  }, [localProfileId, navigate, uid, visibleHistoryCount]);

  const selectTab = useCallback((tab: "games" | "saved" | "public"): void => {
    if (tab === activeTab) return;
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (tab === "games") next.delete("tab");
      else next.set("tab", tab);
      return next;
    });
  }, [activeTab, setSearchParams]);

  useEffect(() => {
    if (!focusRequest) return;
    const { kind } = focusRequest;
    if (activeTab !== "games") {
      if (kind !== "return") selectTab("games");
      return;
    }

    const origin = kind === "return" ? focusRequest.origin : undefined;
    const key = origin
      ? `${location.key}:${origin.matchId}:${origin.action}`
      : `${location.key}:${kind}`;
    if (focusedRouteKey.current === key) return;
    if (kind === "choose-publish" && historyLoading) return;

    const index = origin
      ? history.findIndex((match) => match.id === origin.matchId)
      : kind === "choose-publish"
        ? history.findIndex((match) => canPublishHistoryMatch(match, uid, localProfileId))
        : -1;
    if (origin && index < 0 && historyLoading) return;

    const match = history[index];
    if (match) {
      const neededCount = Math.max(origin?.visible ?? 0, index + 1);
      if (visibleHistoryCount < neededCount) {
        setVisibleHistoryCount(neededCount);
        return;
      }
    }

    const controlId = match ? myGamesControlId(match.id, origin?.action ?? "publish") : null;
    const frame = window.requestAnimationFrame(() => {
      const control = controlId ? document.getElementById(controlId) : null;
      if (control && origin) {
        const scroller = profileRecordScroller(control);
        if (scroller) scroller.scrollTop = origin.scrollTop;
      }
      const target = control ?? document.getElementById("games-tab");
      target?.focus({ preventScroll: true });
      // A change in text size, language or viewport can move the row since
      // we saved its scroll offset. Keep the restored focus fully visible.
      target?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      focusedRouteKey.current = key;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [
    activeTab,
    focusRequest,
    history,
    historyLoading,
    localProfileId,
    location.key,
    selectTab,
    uid,
    visibleHistoryCount,
  ]);

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    const tabs = ["games", "saved", "public"] as const;
    const currentIndex = tabs.indexOf(activeTab);
    let nextIndex: number | null = null;
    if (event.key === "ArrowLeft") nextIndex = (currentIndex + tabs.length - 1) % tabs.length;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = tabs.length - 1;
    if (nextIndex === null) return;
    const nextTab = tabs[nextIndex]!;
    selectTab(nextTab);
    document.getElementById(`${nextTab}-tab`)?.focus();
    event.preventDefault();
  }
  const profileActionDisabled =
    profileActionBusy
    || cloudAuth.status === "loading"
    || (signedIn && cloudProfile.status === "loading");
  const resetText = signedIn
    ? t.resetPrivate
    : t.resetLocal;
  const confirmationButtonText = confirmingProfileAction === "delete" ? t.deleteCloud : t.reset;

  function resetLocalProfileData(): void {
    const localStore = localProfileStore.getState();
    localStore.resetLocalProfile();
    clearReplayAnalysisCache();
    localStore.ensureLocalProfile();
  }

  async function resetSignedInProfile(): Promise<void> {
    if (cloudAuth.status !== "signed_in" || !cloudAuth.user) {
      return;
    }

    const user = cloudAuth.user;
    const localProfileId = localProfileStore.getState().profile?.id;
    const isCurrent = () => cloudAuthStore.getState().user === user
      && localProfileStore.getState().profile?.id === localProfileId;
    const library = await loadPrivateLibrary(user.uid);
    if (!isCurrent()) throw new ProfileActionAccountChanged();
    const owner = `user:${user.uid}` as const;
    const localRevision = replayLibraryStore.getState().revision;
    await replayLibraryStore.getState().replaceEntries(owner, [], isCurrent, {
      expectedRevision: localRevision,
      preflightOnly: true,
    }).catch(() => failureAt("preflightFailed"));
    if (!isCurrent()) throw new ProfileActionAccountChanged();
    const cleared = await savePrivateLibrary(user.uid, [], library?.revision ?? null);
    if (!isCurrent()) throw new ProfileActionAccountChanged();
    await replayLibraryStore.getState().replaceEntries(owner, [], isCurrent, {
      baseRevision: cleared.revision,
      dirty: false,
      expectedRevision: localRevision,
      restoreReview: false,
    }).catch(() => failureAt("deviceFailed"));
    if (!isCurrent()) throw new ProfileActionAccountChanged();
    replayLibrarySync.acceptCleared(user.uid, cleared, { preserveLocal: false });
    await cloudProfileStore.getState().resetForUser(user, createDefaultProfileSettings());
    if (!isCurrent()) throw new ProfileActionAccountChanged();
    await cloudHistoryStore.getState().clearForUser(user);
    if (!isCurrent()) throw new ProfileActionAccountChanged();
    cloudHistoryStore.getState().resetUserCache(user.uid);
    cloudPromotionStore.getState().reset();
    resetLocalProfileData();
  }

  async function deleteSignedInProfile(): Promise<ProfileActionIssue | null> {
    if (cloudAuth.status !== "signed_in" || !cloudAuth.user) {
      return null;
    }

    const user = cloudAuth.user;
    const isCurrent = () => cloudAuthStore.getState().user === user;
    let deviceWarning: ProfileActionIssue | null = null;
    const owner = `user:${user.uid}` as const;
    if (replayLibraryStore.getState().owners[owner]?.entries.length) {
      try {
        await replayLibraryStore.getState().markRestoreReview(owner, true);
      } catch {
        deviceWarning = "markerFailed";
      }
      const localState = replayLibraryStore.getState();
      const localOwner = localState.owners[owner];
      if (!localOwner?.restoreReview || !localOwner.durable || localState.sessionOnly) {
        deviceWarning ??= "markerTemporary";
      }
    }
    if (!isCurrent()) throw new ProfileActionAccountChanged();
    const cleared = await clearSharingData(user.uid).catch(() => failureAt("sharingFailed"));
    if (!isCurrent()) throw new ProfileActionAccountChanged();
    // Preserve local copies, but require review before any future re-upload.
    replayLibrarySync.acceptCleared(user.uid, cleared.privateLibrary);
    await cloudHistoryStore.getState().clearForUser(user);
    if (!isCurrent()) throw new ProfileActionAccountChanged();
    await cloudProfileStore.getState().deleteForUser(user);
    if (!isCurrent()) throw new ProfileActionAccountChanged();
    cloudHistoryStore.getState().resetUserCache(user.uid);
    cloudPromotionStore.getState().reset();
    await cloudAuthStore.getState().signOut();
    return deviceWarning;
  }

  async function confirmProfileAction(): Promise<void> {
    const action = confirmingProfileAction;
    if (!action) {
      return;
    }

    const actionUser = cloudAuthStore.getState().user;
    const actionLocalId = localProfileStore.getState().profile?.id;
    setProfileActionBusy(true);
    setProfileActionError(null);
    try {
      let completionMessage: ProfileActionIssue | null = null;
      if (action === "delete") {
        completionMessage = await deleteSignedInProfile();
      } else if (signedIn) {
        await resetSignedInProfile();
      } else {
        await replayLibraryStore.getState().clearOwner("guest");
        resetLocalProfileData();
      }
      setConfirmingProfileAction(null);
      setProfileActionError(completionMessage);
    } catch (error) {
      if (error instanceof ProfileActionAccountChanged ||
        (cloudAuthStore.getState().user === actionUser && localProfileStore.getState().profile?.id === actionLocalId)) {
        setProfileActionError(error instanceof ProfileActionAccountChanged ? "accountChanged"
          : isPermissionDenied(error) ? "permissionDenied"
            : error instanceof ProfileActionFailure ? error.issue : "cleanupFailed");
      }
    } finally {
      setProfileActionBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerCopy}>
          <p className="uiPageEyebrow">{t.record}</p>
          <h1 className={styles.title}>{t.profile}</h1>
        </div>
        <div className={styles.headerActions}>
          <LanguagePicker />
          <Link aria-label={t.play} className="uiAction uiActionPrimary" to="/match/local">
            <Icon className="uiIconDesktop" name="play" />
            <span className="uiActionLabel">{t.play}</span>
          </Link>
          <Link aria-label={t.settings} className="uiAction uiActionSecondary" to="/settings">
            <Icon className="uiIconDesktop" name="settings" />
            <span className="uiActionLabel">{t.settings}</span>
          </Link>
          <Link aria-label={t.home} className="uiAction uiActionNeutral" to="/">
            <Icon className="uiIconDesktop" name="home" />
            <span className="uiActionLabel">{t.home}</span>
          </Link>
        </div>
      </header>

      <section className={styles.layout}>
        <aside className={styles.sidePanel}>
          <section className={`${styles.sideSection} ${styles.identitySection}`}>
            <div className={styles.sectionHeader}>
              <p className="uiSectionLabel">{t.identity}</p>
              <p className={styles.badge}>{cloudBadge}</p>
            </div>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>{t.name}</span>
              <ComposingInput
                key={localProfileId}
                aria-label={t.name}
                className="uiInput"
                onCommit={(value) => {
                  localProfileStore.getState().renameDisplayName(value);
                }}
                placeholder={t.name}
                type="text"
                value={localDisplayName}
              />
            </label>
            <div className={styles.cloudStatus}>
              <div className={styles.cloudCopy}>
                <p className={styles.cloudTitle}>{cloudTitle}</p>
                <p className={styles.cloudText}>{cloudText}</p>
                {cloudError ? <p className={styles.cloudError}>{t[cloudError]}</p> : null}
              </div>
              {cloudAuth.status === "signed_in" ? (
                <button
                  aria-label={t.signOut}
                  className="uiAction uiActionNeutral"
                  disabled={profileActionBusy}
                  onClick={() => {
                    void cloudAuthStore.getState().signOut();
                  }}
                  type="button"
                >
                  <Icon name="signOut" /><span className="uiActionLabel">{t.signOut}</span>
                </button>
              ) : (
                <button
                  aria-label={cloudAuth.status === "loading" ? t.checking : t.signIn}
                  className="uiAction uiActionSecondary"
                  disabled={!cloudAuth.isConfigured || cloudAuth.status === "loading"}
                  onClick={() => {
                    void cloudAuthStore.getState().signInWithGoogle();
                  }}
                  type="button"
                >
                  <Icon name="signIn" />
                  <span className="uiActionLabel">
                    {cloudAuth.status === "loading" ? t.checking : t.signIn}
                  </span>
                </button>
              )}
            </div>
          </section>

          <div className="uiDivider" />

          <details key={isCompact ? "compact" : "wide"} className={styles.accountControls} open={!isCompact || accountOpen}
            onToggle={(event) => { if (isCompact) setAccountOpen(event.currentTarget.open); }}>
            <summary><Icon name="settings" /><span>{t.controls}</span></summary>
            {isCompact && <div className={styles.mobileCloudDetails}>
              <p className={styles.cloudTitle}>{cloudTitle}</p>
              <p className={styles.cloudText}>{cloudText}</p>
              {cloudError ? <p className={styles.cloudError} role="alert">{t[cloudError]}</p> : null}
            </div>}
            <section className={`${styles.sideSection} ${styles.resetSection}`}>
              {profileActionError ? <p role="alert">{t[profileActionError]}</p> : null}
              {confirmingProfileAction ? (
                <div className={styles.resetConfirm}>
                  {signedIn && <p className={styles.resetConfirmText}>{t.signedIn} <strong>{cloudAuth.user?.displayName}</strong></p>}
                  {confirmingProfileAction === "delete" ? (
                    <>
                      <strong>{t.deleteQuestion}</strong>
                      <p className={styles.resetConfirmText}>
                        {t.cloudScope}
                      </p>
                      <p className={styles.resetConfirmText}>
                        {t.browserScope}
                      </p>
                      <p className={styles.resetConfirmText}>
                        {t.linksScope}
                      </p>
                    </>
                  ) : (
                    <p className={styles.resetConfirmText}>{resetText}</p>
                  )}
                  <div className={styles.resetConfirmActions}>
                    <div className={styles.resetConfirmPrimaryActions}>
                      <button
                        className="uiAction uiActionDanger"
                        disabled={profileActionDisabled}
                        onClick={() => {
                          void confirmProfileAction();
                        }}
                        type="button"
                      >
                        <Icon name={confirmingProfileAction === "delete" ? "trash" : "reset"} />
                        <span className="uiActionLabel">{confirmationButtonText}</span>
                      </button>
                      <button
                        className="uiAction uiActionNeutral"
                        disabled={profileActionBusy}
                        onClick={() => {
                          setConfirmingProfileAction(null);
                        }}
                        type="button"
                      >
                        <span className="uiActionLabel">{t.cancel}</span>
                      </button>
                    </div>
                    {signedIn && confirmingProfileAction === "reset" ? (
                      <button
                        className="uiAction uiActionNeutral"
                        disabled={profileActionBusy}
                        onClick={() => {
                          setConfirmingProfileAction("delete");
                        }}
                        type="button"
                      >
                        <Icon name="trash" /><span className="uiActionLabel">{t.deleteAction}</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : (
                <button
                  className={`uiAction uiActionNeutral ${styles.resetTrigger}`}
                  disabled={profileActionDisabled}
                  onClick={() => {
                    setProfileActionError(null);
                    setConfirmingProfileAction("reset");
                  }}
                  type="button"
                >
                  <Icon className="uiIconDesktop" name="reset" />
                  <span className="uiActionLabel">{signedIn ? t.resetPrivateData : t.resetProfile}</span>
                </button>
              )}
            </section>
          </details>
        </aside>

        <section className={styles.recordPanel}>
          <div className={styles.recordHeader}>
            <div role="tablist" aria-label={t.sections} className={styles.recordTabs}>
              {([['games', t.myGames], ['saved', t.savedReplays], ['public', t.publicProfile]] as const).map(([tab, label]) =>
                <button key={tab} id={`${tab}-tab`} type="button" role="tab" aria-selected={activeTab === tab}
                  aria-controls={`${tab}-records`} tabIndex={activeTab === tab ? 0 : -1}
                  className={`uiAction ${activeTab === tab ? 'uiActionSecondary' : 'uiActionNeutral'}`}
                  onClick={() => selectTab(tab)} onKeyDown={handleTabKeyDown}>{label}</button>)}
            </div>
            {historyStatus && activeTab === "games" ? (
              <p className={historyStatusClassName} aria-live="polite">{historyStatus.label}</p>
            ) : null}
          </div>
          <div id={`${activeTab}-records`} role="tabpanel" aria-labelledby={`${activeTab}-tab`}
            className={activeTab === 'games' ? styles.recordContents : styles.libraryContents}>
          {activeTab === 'public' ? (
            <PublicProfileManager
              history={history}
              historyLoading={historyLoading}
              stats={stats}
              statsReady={statsReady}
              statsBlocker={statsBlocker}
            />
          ) : activeTab === 'saved' ? <ReplayLibraryPanel /> : <>
          {historyStatus?.notice ? (
            <p className={styles.historyNotice} role="status">{historyStatus.notice}</p>
          ) : <div className={styles.summaryGrid}>
            <article className={styles.summaryTile}>
              <span className={styles.summaryValue}>{stats.matches}</span>
              <span className={styles.summaryLabel}>{st.games}</span>
            </article>
            <article className={styles.summaryTile}>
              <span className={styles.summaryValue}>{stats.wins}</span>
              <span className={styles.summaryLabel}>{st.wins}</span>
            </article>
            <article className={styles.summaryTile}>
              <span className={styles.summaryValue}>{stats.losses}</span>
              <span className={styles.summaryLabel}>{st.losses}</span>
            </article>
            <article className={styles.summaryTile}>
              <span className={styles.summaryValue}>{stats.draws}</span>
              <span className={styles.summaryLabel}>{st.draws}</span>
            </article>
          </div>}
          <div
            className={`${styles.historyHead} ${
              history.length === 0 ? styles.historyHeadEmpty : ""
            }`}
            aria-hidden="true"
          >
            {history.length > 0 ? (
              <>
              <span className={styles.historyHeadLabel}>{t.board}</span>
              <span className={styles.historyHeadLabel}>{t.resultAndOpponent}</span>
              <span className={styles.historyHeadLabel}>{t.game}</span>
              <span className={styles.historyHeadLabel}>{t.played}</span>
              <span className={styles.historyHeadSpacer} />
              </>
            ) : null}
          </div>
          <div className={styles.historyBody}>
            {history.length > 0 ? (
              <ol className={styles.historyList}>
                {visibleHistory.map((match) => (
                  <HistoryRow
                    key={match.id}
                    match={match}
                    localProfileId={localProfileId}
                    uid={uid}
                    localDisplayName={localDisplayName}
                    canPublish={canPublishHistoryMatch(match, uid, localProfileId)}
                    onNavigate={navigateFromHistory}
                  />
                ))}
              </ol>
            ) : historyStatus?.notice ? null : (
              <div className={styles.historyEmpty}>
                <div className={styles.historyEmptyCopy}>
                  <p className={styles.historyEmptyTitle}>{stats.matches ? t.noReplay : t.noGames}</p>
                  <p className={styles.historyEmptyText}>
                    {t.emptyHint}
                  </p>
                </div>
                <Link className="uiAction uiActionPrimary" to="/match/local">
                  <Icon className="uiIconDesktop" name="play" />
                  <span className="uiActionLabel">{t.playGame}</span>
                </Link>
              </div>
            )}
            {hiddenHistoryCount > 0 ? (
              <button
                className={`uiAction uiActionNeutral ${styles.historyMoreAction}`}
                onClick={() => {
                  setVisibleHistoryCount((count) =>
                    Math.min(history.length, count + HISTORY_VISIBLE_BATCH_SIZE)
                  );
                }}
                type="button"
              >
                <span className="uiActionLabel">{t.more}</span>
              </button>
            ) : null}
          </div>
          </>}
          </div>
        </section>
      </section>
    </main>
  );
}
