import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useStore } from "zustand";

import { useLanguageId, useLocale, useMessages } from "../i18n/Language";
import { library } from "../i18n/library";
import { cloudAuthStore } from "../cloud/auth_store";
import { game } from "../i18n/game";
import { SharingConflictError } from "../cloud/sharing_common";
import { replayRowTitles } from "../replay/local_replay";
import { decodePortableReplay } from "../replay/portable_replay_codec";
import type { PortableReplayV1 } from "../replay/portable_replay";
import { currentReplayLibraryOwner, LibraryActionError, replayLibraryStore } from "../replay/replay_library_store";
import {
  commitReplayLibraryMerge, EMPTY_LIBRARY_SYNC, planReplayLibraryMerge, replayLibrarySync,
  type LibrarySyncUser, type ReplayLibraryMergePlan,
} from "../replay/replay_library_sync";
import {
  commitGuestReplayImport, planGuestReplayImport, saveReplayCopy, type ReplayLibraryImportPlan,
} from "../replay/replay_library_actions";
import { Icon } from "../ui/Icon";
import { profileRecordScroller } from "./profile_scroll";
import { ReplayThumbnail } from "./ReplayThumbnail";
import { ReplayLibraryReview, replayReviewTitle, type ReplayReviewRow } from "./ReplayLibraryReview";
import {
  rememberSavedReplayReturn, savedReplayControlId, savedReplayReturnFromState, SAVED_REPLAYS_VISIBLE_BATCH,
} from "./saved_replay_navigation";
import styles from "./ReplayLibraryPanel.module.css";

type LibraryIssue = LibraryActionError["issue"] | "saveFailed" | "removeFailed" | "removeSyncFailed"
  | "conflict" | "cloudFailed" | "reviewFailed";

function useStorageIssue(hasLinkReminder: boolean) {
  return useStore(replayLibraryStore, (state) => {
    if (!state.storageError) return null;
    if (state.readOnly) return "readOnly";
    if (state.quotaExceeded) return hasLinkReminder ? "quotaShort" : "quota";
    if (state.sessionOnly) return hasLinkReminder ? "deviceFailedShort" : "deviceFailed";
    return "cleanupFailed";
  });
}

function useOwner() {
  useStore(cloudAuthStore, (state) => state.status);
  useStore(cloudAuthStore, (state) => state.user?.uid);
  return currentReplayLibraryOwner();
}

export function SaveReplayButton({ replay, fingerprint, moveIndex }: {
  replay: PortableReplayV1;
  fingerprint: string;
  moveIndex?: number;
}) {
  const t = useMessages(library);
  const owner = useOwner();
  const checkingAccount = useStore(cloudAuthStore, (state) => state.status === "loading");
  const restoringUser = useStore(cloudAuthStore, (state) => state.status === "loading" && !!state.user);
  const bucket = useStore(replayLibraryStore, (state) => state.owners[owner]);
  const readOnly = useStore(replayLibraryStore, (state) => state.readOnly);
  const volatile = useStore(replayLibraryStore, (state) => state.sessionOnly);
  const sync = useStore(replayLibrarySync.store, (state) => owner === "guest" ? EMPTY_LIBRARY_SYNC : state.users[owner.slice(5)] ?? EMPTY_LIBRARY_SYNC);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<LibraryIssue | null>(null);
  const saved = bucket?.entries.some((entry) => entry.fingerprint === fingerprint);
  const cloudSaved = saved && owner !== "guest" && !bucket?.dirty && sync.loaded && sync.status === "synced";
  const sessionOnly = !cloudSaved && (saved ? bucket?.durable === false : volatile);
  const storageError = useStorageIssue(sessionOnly);
  const awayFromEnd = (moveIndex ?? replay.viewPly ?? replay.moves.length) < replay.moves.length;
  const action = checkingAccount && !volatile ? t.saveWhileWaiting : t.saveReplay;
  const label = saved ? sessionOnly ? t.session : t.saved : busy ? t.saving : action;
  let saveMessage = "";
  if (cloudSaved) {
    saveMessage = t.savedAccount;
    if (storageError) saveMessage += t.missingLocal;
  } else if (sessionOnly) {
    saveMessage = saved
      ? t.temporary
      : t.noStorage;
    if (owner !== "guest") saveMessage += t.unconfirmed;
  } else if (saved) {
    if (owner === "guest") saveMessage = t.savedBrowser;
    else if (sync.hasIncoming || sync.status === "conflict") {
      saveMessage = t.different;
    } else if (sync.status === "error") {
      saveMessage = t.syncFailed;
    } else if (bucket?.dirty) {
      saveMessage = t.syncPending;
    } else {
      saveMessage = t.checkAccount;
    }
  }
  return <section className={styles.panel} aria-label={t.saveReplay}>
    <button className="uiAction uiActionSecondary" type="button" disabled={saved || busy || readOnly || restoringUser}
      onClick={async () => {
        // The label describes the owner at render time. If the account
        // changed before the click, never redirect a local save to it.
        const current = cloudAuthStore.getState();
        if (currentReplayLibraryOwner() !== owner || (current.status === "loading" && current.user)) {
          setError("saveFailed");
          return;
        }
        setBusy(true); setError(null);
        try { await saveReplayCopy(replay); } catch (failure) { setError(failure instanceof LibraryActionError ? failure.issue : "saveFailed"); }
        finally { setBusy(false); }
      }}><Icon name="save" /><span className="uiActionLabel">{label}</span></button>
    {!saved && !readOnly && !volatile && <div className={styles.saveScope}>
      <span className="uiSectionLabel">{t.privateCopy}</span>
      <span className={styles.saveTarget}>{owner === "guest" ? t.browser : t.account}</span>
    </div>}
    {!saved && !readOnly && awayFromEnd && <p className={styles.saveNotice}>{t.defaultOpening}</p>}
    {saveMessage && <p role="status" className={storageError || (owner !== "guest" && !cloudSaved) ? styles.saveNotice : styles.saveStatus}>{saveMessage}</p>}
    {(error || storageError || bucket?.error) && <p role="alert">{t[error ?? storageError ?? "deviceFailed"]}</p>}
  </section>;
}

function ReplayLibraryEntries({ canConfirmEmpty }: { canConfirmEmpty: boolean }) {
  const t = useMessages(library);
  const owner = useOwner();
  const locale = useLocale();
  const g = useMessages(game);
  const location = useLocation();
  const navigate = useNavigate();
  const origin = useMemo(() => savedReplayReturnFromState(location.state, owner), [location.state, owner]);
  const returned = useRef("");
  const bucket = useStore(replayLibraryStore, (state) => state.owners[owner]);
  const [visible, setVisible] = useState(origin?.visible ?? SAVED_REPLAYS_VISIBLE_BATCH);
  const [error, setError] = useState<LibraryIssue | null>(null);
  const entries = useMemo(() => (bucket?.entries ?? []).filter((entry) => entry.kind === "saved"), [bucket?.entries]);
  const rows = useMemo(() => entries.slice(0, visible).map((entry) => {
    try {
      const { replay } = decodePortableReplay(entry.payload);
      const opening = entry.metadata.opening_ply ?? replay.moves.length;
      return {
        entry,
        title: entry.metadata.title || `${replay.black.name} · ${replay.white.name}`,
        ruleset: replay.ruleset,
        position: { moves: replay.moves, opening },
      };
    } catch {
      return { entry, title: null, ruleset: null, position: null };
    }
  }), [entries, visible]);

  useEffect(() => {
    if (!origin || returned.current === location.key) return;
    const request = window.requestAnimationFrame(() => {
      const control = document.getElementById(savedReplayControlId(origin.fingerprint));
      if (!control) return;
      returned.current = location.key;
      const scroller = profileRecordScroller(control);
      if (scroller) scroller.scrollTop = origin.scrollTop;
      control.focus({ preventScroll: true });
      control.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    return () => window.cancelAnimationFrame(request);
  }, [location.key, origin, rows.length]);

  if (entries.length === 0) return canConfirmEmpty ? <p>{t.noReplays}</p> : null;
  const rowTitles = replayRowTitles(rows.map(({ title }) => title ?? t.unavailable), g.repeatedTitle);
  return <>
    <ul className={styles.entries}>
      {rows.map(({ entry, title, ruleset, position }, index) => (
        <li className={styles.entry} key={entry.fingerprint}>
          <div className={styles.thumbnail}><ReplayThumbnail position={position} /></div>
          <div className={styles.entryCopy}>
            <h3>{title ?? t.unavailable}</h3>
            {position && ruleset && <small>{g.variant(ruleset)} · {g.moveCount(position.moves.length)}</small>}
            <small>
              {position && `${g.position(position.opening, position.moves.length)} · `}
              {t.saveDate(new Date(entry.saved_at).toLocaleDateString(locale))}
            </small>
          </div>
          <div className={styles.actions}>
            <Link aria-label={t.open(rowTitles[index])} className="uiAction uiActionSecondary" id={savedReplayControlId(entry.fingerprint)}
              to={`/replay/portable-${entry.fingerprint}`}
              onClick={(event) => {
                if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
                const savedReplayReturn = {
                  owner, fingerprint: entry.fingerprint, visible,
                  scrollTop: Math.max(0, profileRecordScroller(event.currentTarget)?.scrollTop ?? 0),
                };
                rememberSavedReplayReturn(savedReplayReturn);
                event.preventDefault();
                navigate(`/replay/portable-${entry.fingerprint}`, { state: { savedReplayReturn } });
              }}>
              <Icon name="replay" /><span className="uiActionLabel">{t.replay}</span>
            </Link>
            <button aria-label={t.remove(rowTitles[index])} className="uiAction uiActionNeutral uiActionIconOnly" type="button" onClick={async () => {
              if (!window.confirm(t.confirmRemove)) return;
              setError(null);
              let removed = false;
              try {
                await replayLibraryStore.getState().removeReplay(owner, entry.fingerprint);
                removed = true;
                if (owner !== "guest" && replayLibrarySync.store.getState().users[owner.slice(5)]?.loaded) {
                  await replayLibrarySync.sync(owner.slice(5));
                }
              } catch (failure) {
                setError(failure instanceof LibraryActionError ? failure.issue : removed ? "removeSyncFailed" : "removeFailed");
              }
            }}><Icon name="trash" /></button>
          </div>
        </li>
      ))}
    </ul>
    {visible < entries.length && <button className="uiAction uiActionNeutral" type="button"
      onClick={() => setVisible(Math.min(64, visible + SAVED_REPLAYS_VISIBLE_BATCH))}>{t.more}</button>}
    {error && <p role="alert">{t[error]}</p>}
  </>;
}

function librarySyncMessage(t: typeof library.en, sync: LibrarySyncUser, hasCopies: boolean, synced: boolean): string {
  if (synced) return t.synced;
  switch (sync.status) {
    case "error":
      return t.checkFailed;
    case "conflict":
      if (!sync.hasIncoming) return t.reloadFirst;
      if (hasCopies && !sync.incoming?.entries.length) {
        return t.emptyCloud;
      }
      return t.reviewFirst;
    case "syncing":
      return t.syncing;
    case "pending":
    case "synced": // The on-device list can change after the last successful sync.
      return t.waiting;
    case "idle":
    case "loading":
      return hasCopies ? t.checking : t.loading;
  }
}

export function ReplayLibraryPanel() {
  const t = useMessages(library);
  const owner = useOwner();
  const uid = owner === "guest" ? null : owner.slice(5);
  const checkingAccount = useStore(cloudAuthStore, (state) => state.status === "loading");
  const bucket = useStore(replayLibraryStore, (state) => state.owners[owner]);
  const readOnly = useStore(replayLibraryStore, (state) => state.readOnly);
  const volatile = useStore(replayLibraryStore, (state) => state.sessionOnly);
  const storageError = useStorageIssue(volatile);
  const guestCount = useStore(replayLibraryStore, (state) => state.owners.guest?.entries.length ?? 0);
  const sync = useStore(replayLibrarySync.store, (state) => uid ? state.users[uid] ?? EMPTY_LIBRARY_SYNC : EMPTY_LIBRARY_SYNC);
  const [error, setError] = useState<LibraryIssue | null>(null);
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<{
    kind: "merge"; plan: ReplayLibraryMergePlan;
  } | {
    kind: "import"; plan: ReplayLibraryImportPlan;
  } | null>(null);
  const visibleReview = review && review.plan.uid === uid ? review : null;
  const syncError = sync.cloudCommitted ? "cloudOnly"
    : !sync.error || (sync.hasIncoming && sync.status === "conflict") ? null
    : sync.status === "conflict" ? "conflict" : "cloudFailed";
  const problem = error ?? syncError ?? storageError ?? (bucket?.error ? "deviceFailed" : null);
  const languageId = useLanguageId();
  const synced = sync.loaded && sync.status === "synced" && !bucket?.dirty;
  const hasCopies = bucket?.entries.some((entry) => entry.kind === "saved");
  const canConfirmEmpty = !checkingAccount && !readOnly && (!uid || synced);
  const status = librarySyncMessage(t, sync, Boolean(hasCopies), synced);
  const reviewRows = useMemo<ReplayReviewRow[]>(() => !visibleReview ? [] : visibleReview.kind === "merge"
    ? visibleReview.plan.rows.map(({ fingerprint, status, local, cloud }) => ({
      fingerprint, conflict: status === "metadata-conflict", local, incoming: cloud,
      title: replayReviewTitle((local ?? cloud)!, languageId),
    }))
    : visibleReview.plan.rows.map(({ fingerprint, status, account, guest }) => ({
      fingerprint, conflict: status === "metadata-conflict", local: account, incoming: guest,
      title: replayReviewTitle(account ?? guest, languageId),
    })), [visibleReview, languageId]);
  const run = async (operation: () => Promise<unknown>) => {
    setBusy(true); setError(null);
    try {
      await operation();
    } catch (failure) {
      setError(failure instanceof LibraryActionError ? failure.issue
        : failure instanceof SharingConflictError ? "conflict"
        : uid && replayLibrarySync.store.getState().users[uid]?.status === "error" ? "cloudFailed" : "reviewFailed");
    }
    finally { setBusy(false); }
  };
  useEffect(() => {
    setError(null);
    setReview(null);
    if (uid) void run(() => replayLibrarySync.reload(uid));
  }, [uid]);
  return <section className={styles.panel} aria-label={t.savedReplays}>
    <h2>{t.savedReplays}</h2>
    <p>{t.description}</p>
    {checkingAccount && !hasCopies ? <p role="status">{t.loading}</p> : uid ? <>
      <p role="status">{status}</p>
      <div className={styles.actions}>
        <button className="uiAction uiActionSecondary" type="button" disabled={busy} onClick={() => {
          setReview(null);
          void run(async () => {
            await replayLibraryStore.getState().refreshFromStorage();
            if (currentReplayLibraryOwner() === owner) await replayLibrarySync.reload(uid);
          });
        }}><Icon name="reset" />{t.reload}</button>
        <button className="uiAction uiActionSecondary" type="button" disabled={busy || readOnly || !!visibleReview || sync.hasIncoming || sync.status === "conflict"} onClick={() => void run(() => replayLibrarySync.sync(uid))}><Icon name="sync" />{t.sync}</button>
        {guestCount > 0 && <button className="uiAction uiActionNeutral" type="button"
          disabled={busy || readOnly || !!visibleReview || sync.hasIncoming || sync.status === "conflict"}
          onClick={() => void run(async () => {
            const plan = await planGuestReplayImport(uid);
            if (currentReplayLibraryOwner() === owner) setReview({ kind: "import", plan });
          })}><Icon name="copy" />{t.copyGuest(guestCount)}</button>}
      </div>
      {sync.hasIncoming && !visibleReview && <div className={styles.conflict}>
        <p>{t.deviceLabel} {t.count(bucket?.entries.length ?? 0)}</p>
        <p>{t.accountLabel} {t.count(sync.incoming?.entries.length ?? 0)}</p>
        <p>{t.loseCopies}</p>
        <div className={styles.actions}>
          <button className="uiAction uiActionSecondary" type="button" disabled={busy} onClick={() => {
            if (window.confirm(t.confirmReplace)) {
              void run(() => replayLibrarySync.useCloud(uid, true));
            }
          }}>{t.useAccount}</button>
          <button className="uiAction uiActionSecondary" type="button" disabled={busy} onClick={() => void run(async () => {
            const plan = await planReplayLibraryMerge(uid);
            if (currentReplayLibraryOwner() === owner) setReview({ kind: "merge", plan });
          })}>{t.reviewMerge}</button>
        </div>
      </div>}
      {visibleReview && <ReplayLibraryReview kind={visibleReview.kind} rows={reviewRows} busy={busy}
        onCancel={() => setReview(null)} onApply={(choices) => void run(async () => {
          if (visibleReview.kind === "merge") {
            const selected = Object.fromEntries(Object.entries(choices).map(([fingerprint, choice]) =>
              [fingerprint, choice === "local" ? "local" : "cloud"] as const));
            await commitReplayLibraryMerge(visibleReview.plan, selected);
          } else {
            const selected = Object.fromEntries(Object.entries(choices).map(([fingerprint, choice]) =>
              [fingerprint, choice === "local" ? "account" : "guest"] as const));
            await commitGuestReplayImport(visibleReview.plan, selected);
          }
          if (currentReplayLibraryOwner() === owner) setReview(null);
        })} />}
      {volatile && <p>{t.volatileWarning}</p>}
    </> : !readOnly && <p>{volatile
      ? t.guestTemporary
      : t.guestBrowser}{t.guestImport}</p>}
    {problem && <p role="alert">{t[problem]}</p>}
    <ReplayLibraryEntries key={owner} canConfirmEmpty={canConfirmEmpty} />
  </section>;
}
