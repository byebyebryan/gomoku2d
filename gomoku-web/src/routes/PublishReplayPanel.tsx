import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useStore } from "zustand";

import { useMessages } from "../i18n/Language";
import { publishCopy } from "../i18n/publish";
import { cloudAuthStore } from "../cloud/auth_store";
import {
  loadCatalogPage,
  loadPublicProfile,
  saveCatalogPage,
  type PublicProfileSnapshot,
} from "../cloud/sharing_public";
import type { SavedMatchSide, SavedMatchV2 } from "../match/saved_match";
import { localProfileStore } from "../profile/local_profile_store";
import { game } from "../i18n/game";
import { ComposingInput } from "../ui/ComposingInput";
import { SharingConflictError } from "../cloud/sharing_common";
import { portableReplayFromSavedMatch, validatePortableReplay, type PortableReplayV1 } from "../replay/portable_replay";
import { encodePortableReplay, portableReplayFingerprint } from "../replay/portable_replay_codec";
import { publishReplaySide } from "../replay/publish_replay_eligibility";
import { Icon } from "../ui/Icon";
import type { PublicationTarget } from "./my_games_navigation";
import { protectReplayDraftNavigation } from "./replay_draft_navigation";
import styles from "./ShareReplayPanel.module.css";

interface ReplayPreview {
  replay: PortableReplayV1 | null;
  payload: string;
  openingPly: number;
  error: "badGame" | null;
}

interface LoadedPublisher {
  uid: string;
  status: "loading" | "ready" | "error";
  profile: PublicProfileSnapshot | null;
  message: "loadFailed" | "changed" | null;
}

type PublishIssue = "titleRequired" | "incomplete" | "full" | "stale" | "publishFailed";
type PublishNotice = "duplicate" | { title: string; name: string };

function isSignedInAs(uid: string): boolean {
  const currentAuth = cloudAuthStore.getState();
  return currentAuth.status === "signed_in" && currentAuth.user?.uid === uid;
}

function publisherIdentity(
  replay: PortableReplayV1,
  side: SavedMatchSide,
  uid: string,
): PortableReplayV1 {
  const participant = replay[side];
  if (participant.kind !== "human") {
    throw new Error("The selected player is not a human participant in this game.");
  }
  return {
    ...replay,
    [side]: { ...participant, profileUid: uid },
  };
}

export function PublishReplayPanel({
  match,
  source,
  eligible,
  moveIndex,
  open,
  onClose,
  ownerPractice,
  entryUid,
  entryMove,
  backToMyGames = false,
  playback,
  onMoveChange,
  onManageProfile,
}: {
  match: SavedMatchV2;
  source?: PortableReplayV1;
  eligible: boolean;
  moveIndex: number;
  open: boolean;
  onClose: () => void;
  ownerPractice?: boolean;
  entryUid?: string;
  entryMove?: number;
  backToMyGames?: boolean;
  playback?: ReactNode;
  onMoveChange?: (move: number) => void;
  onManageProfile?: () => void;
}) {
  const t = useMessages(publishCopy);
  const g = useMessages(game);
  const auth = useStore(cloudAuthStore);
  const localProfileId = useStore(localProfileStore, (state) => state.profile?.id ?? null);
  const activeUid = auth.status === "signed_in" ? auth.user?.uid ?? null : null;
  const side = eligible && (!entryUid || entryUid === activeUid)
    ? publishReplaySide(match, activeUid, localProfileId, ownerPractice)
    : null;
  const uid = side ? activeUid : null;
  const startMove = entryMove ?? moveIndex;
  const backRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const chooseRef = useRef<HTMLButtonElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const listingRef = useRef<HTMLAnchorElement>(null);
  const mayPop = useRef<(delta: number) => boolean>(() => true);
  const [publisher, setPublisher] = useState<LoadedPublisher | null>(null);
  const [opening, setOpening] = useState(startMove);
  const [customTitle, setCustomTitle] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const discardExit = useRef(onClose);
  const [listing, setListing] = useState<PublicationTarget | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<PublishIssue | null>(null);
  const [notice, setNotice] = useState<PublishNotice | null>(null);
  const [previewReloadRequired, setPreviewReloadRequired] = useState(false);
  const latestUidRef = useRef<string | null>(uid);
  latestUidRef.current = uid;
  const requestRef = useRef(0);
  const isLiveOwner = (requestedUid: string) => latestUidRef.current === requestedUid
    && isSignedInAs(requestedUid);
  const isCurrentRequest = (requestedUid: string, request: number) => isLiveOwner(requestedUid)
    && requestRef.current === request;
  // The suggested title is part of the public draft. Keep its language
  // from entry so switching the UI never rewrites the publication preview.
  const [suggestTitle, setSuggestTitle] = useState(() => t.defaultTitle);
  const title = customTitle ?? suggestTitle(opening);
  const dirty = !listing && (opening !== startMove || title !== suggestTitle(startMove));

  const preview = useMemo<ReplayPreview>(() => {
    if (!open || !uid) return { replay: null, payload: "", openingPly: opening, error: null };
    let original: PortableReplayV1 | null = source ?? null;
    try {
      original ??= portableReplayFromSavedMatch(match).replay;
      if (!original) throw new Error("This game could not be converted to a portable replay.");
      if (!side) throw new Error("This game does not identify your human player for public attribution.");
      const replay = publisherIdentity({ ...original, viewPly: opening }, side, uid);
      const validated = validatePortableReplay(replay);
      return {
        replay: validated.replay,
        payload: encodePortableReplay(validated.replay),
        openingPly: validated.replay.viewPly ?? opening,
        error: null,
      };
    } catch {
      return {
        replay: original,
        payload: "",
        openingPly: opening,
        error: "badGame",
      };
    }
  }, [match, open, opening, side, source, uid]);

  const publisherForCurrentUid = publisher?.uid === uid ? publisher : null;

  const loadPublisher = async (requestedUid = uid) => {
    if (preview.error || !requestedUid || !isLiveOwner(requestedUid)) return;
    const request = ++requestRef.current;
    const isCurrent = () => isCurrentRequest(requestedUid, request);
    setPublisher({ uid: requestedUid, status: "loading", profile: null, message: null });
    setError(null);
    setNotice(null);
    try {
      const profile = await loadPublicProfile(requestedUid);
      if (!isCurrent()) return;
      setPreviewReloadRequired(false);
      setPublisher({ uid: requestedUid, status: "ready", profile, message: null });
    } catch {
      if (isCurrent()) {
        setPublisher({ uid: requestedUid, status: "error", profile: null, message: "loadFailed" });
      }
    }
  };

  const publish = async () => {
    const replayForPublish = preview.replay;
    const payloadForPublish = preview.payload;
    const previewProfile = publisherForCurrentUid?.profile;
    if (!uid || !replayForPublish || !payloadForPublish || preview.error || !previewProfile?.enabled || pending) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError("titleRequired");
      return;
    }
    const request = ++requestRef.current;
    const currentUid = uid;
    const isCurrent = () => isCurrentRequest(currentUid, request);
    setPending(true);
    setError(null);
    setNotice(null);

    try {
      const root = await loadPublicProfile(currentUid);
      if (!isCurrent()) return;
      if (!root?.enabled || root.generation !== previewProfile.generation || root.revision !== previewProfile.revision) {
        setPreviewReloadRequired(true);
        setPublisher({
          uid: currentUid,
          status: "error",
          profile: null,
          message: "changed",
        });
        return;
      }

      const pages = await Promise.all([0, 1, 2, 3].map((pageId) => loadCatalogPage(currentUid, pageId)));
      if (!isCurrent()) return;
      if (pages.some((page, pageId) => (
        !page || page.generation !== root.generation
          || (root.catalogPageCounts !== null && page.entries.length !== root.catalogPageCounts[pageId])
      ))) {
        setError("incomplete");
        return;
      }

      const validated = validatePortableReplay(replayForPublish);
      const fingerprint = await portableReplayFingerprint(validated);
      if (!isCurrent()) return;
      const existing = pages.find((page) => page!.entries.some((entry) => entry.fingerprint === fingerprint));
      if (existing) {
        setListing({ uid: currentUid, fingerprint, pageId: existing.pageId });
        setNotice("duplicate");
        setPublisher({ uid: currentUid, status: "ready", profile: root, message: null });
        return;
      }

      const availablePage = pages.find((page) => page!.entries.length < 8);
      if (!availablePage) {
        setError("full");
        return;
      }
      const updated = await saveCatalogPage(currentUid, availablePage.pageId, [
        ...availablePage.entries,
        {
          fingerprint,
          payload: payloadForPublish,
          title: cleanTitle,
          view_ply: validated.replay.viewPly ?? 0,
        },
      ], root.revision, root.generation, availablePage.revision);
      if (!isCurrent()) return;
      setListing({ uid: currentUid, fingerprint, pageId: updated.page.pageId });
      setPublisher({ uid: currentUid, status: "ready", profile: updated.profile, message: null });
      setNotice({
        title: updated.page.entries[updated.page.entries.length - 1]?.title ?? cleanTitle,
        name: updated.profile.displayName,
      });
    } catch (publishError) {
      if (isCurrent()) setError(publishError instanceof SharingConflictError ? "stale" : "publishFailed");
    } finally {
      if (isCurrent()) setPending(false);
    }
  };

  useEffect(() => {
    requestRef.current += 1;
    setPublisher(null);
    setPending(false);
    setError(null);
    setNotice(null);
    setPreviewReloadRequired(false);
    setOpening(startMove);
    setSuggestTitle(() => t.defaultTitle);
    setCustomTitle(null);
    setPicking(false);
    setDiscarding(false);
    setListing(null);
    if (open && uid) {
      void loadPublisher(uid);
      headingRef.current?.focus({ preventScroll: true });
      headingRef.current?.scrollIntoView?.({ block: "nearest" });
    }
    // The entry move seeds the draft once. Selecting another frame stays local.
  }, [open, uid, match.id]);

  useLayoutEffect(() => () => { requestRef.current += 1; }, []);

  const finishPicker = (accept: boolean) => {
    if (accept) setOpening(moveIndex);
    onMoveChange?.(accept ? moveIndex : opening);
    setPicking(false);
    setError(null);
    requestAnimationFrame(() => chooseRef.current?.focus());
  };

  const keepEditing = () => {
    setDiscarding(false);
    requestAnimationFrame(() => (titleRef.current ?? backRef.current)?.focus());
  };

  const confirmDiscard = (exit: () => void) => {
    discardExit.current = exit;
    setDiscarding(true);
  };

  const back = () => {
    if (pending) return;
    if (picking) finishPicker(false);
    else if (discarding) keepEditing();
    else if (dirty) confirmDiscard(onClose);
    else onClose();
  };

  const handleEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (!event.repeat) back();
  });

  useEffect(() => {
    if (!open || !uid) return;
    // The read-only replay board is outside the sidebar and remains keyboard accessible.
    const onKeyDown = (event: KeyboardEvent) => handleEscape(event);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, uid]);

  mayPop.current = (delta) => {
    if (pending) return false;
    if (picking) finishPicker(false);
    else if (dirty) confirmDiscard(onClose);
    else if (delta < 0 && !backToMyGames) onClose();
    else return true;
    return false;
  };

  useLayoutEffect(() => {
    if (picking) pickerRef.current?.querySelector<HTMLInputElement>("input[type=range]")?.focus();
    if (discarding) keepRef.current?.focus();
  }, [picking, discarding]);

  useLayoutEffect(() => {
    if (!listing) return;
    listingRef.current?.focus({ preventScroll: true });
    listingRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [listing]);

  useEffect(() => {
    if (!open || !uid) return;
    // Keep the original history index while a blocked pop is being restored.
    // Picker and dirty-state updates can render before the restoration event.
    return protectReplayDraftNavigation((delta) => mayPop.current(delta));
  }, [open, uid, match.id]);

  useEffect(() => {
    if (!open || !uid || (!dirty && !pending)) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [dirty, open, pending, uid]);

  if (!uid) return null;

  return (
    <section className={styles.section} aria-label={t.publishReplay} hidden={!open}>
      <button className={`uiAction uiActionNeutral ${styles.back}`} type="button" ref={backRef} onClick={back} disabled={pending}>
        <Icon name="back" /><span className="uiActionLabel">{picking ? t.backToPublish : backToMyGames ? t.backToGames : t.backToReplay}</span>
      </button>
      <div className={styles.heading}><Icon name="publish" /><h2 ref={headingRef} tabIndex={-1}>{picking ? t.choose : t.publishReplay}</h2></div>
      {open && (
        <div className={styles.body}>
          {picking ? <div className={styles.choice} ref={pickerRef}>
            {playback}
            <button className="uiAction uiActionSecondary" type="button" onClick={() => finishPicker(true)}>
              {t.useThis}
            </button>
            <button className="uiAction uiActionNeutral" type="button" onClick={() => finishPicker(false)}>{t.cancel}</button>
          </div> : discarding ? <div className={styles.choice} role="group" aria-label={t.discard}>
            <p className={styles.note}>{t.discardQuestion}</p>
            <button className="uiAction uiActionSecondary" type="button" ref={keepRef} onClick={keepEditing}>{t.keep}</button>
            <button className="uiAction uiActionDanger" type="button" onClick={() => discardExit.current()}>{t.discardDraft}</button>
          </div> : preview.error ? <p className={styles.error} role="alert">{t[preview.error]}</p> : <>
            {(!publisherForCurrentUid || publisherForCurrentUid.status === "loading") && <p role="status">{t.loading}</p>}
            {publisherForCurrentUid?.status === "error" && (
              <p className={styles.error} role="alert">{t[publisherForCurrentUid.message ?? "loadFailed"]}</p>
            )}
            {publisherForCurrentUid?.status === "error" && (
              <button className="uiAction uiActionNeutral" type="button" onClick={() => void loadPublisher(uid)}>
                {previewReloadRequired ? t.reload : t.retryLoad}
              </button>
            )}
            {error && <p className={styles.error} role="alert">{t[error]}</p>}
            {notice && <p className={styles.message} role="status">{notice === "duplicate" ? t.duplicate : t.published(notice.title, notice.name)}</p>}
            {listing && <Link ref={listingRef} className="uiAction uiActionSecondary" to="/profile?tab=public" replace state={{ publicationTarget: listing }}>
              <Icon name="profile" />{t.view}
            </Link>}

            {publisherForCurrentUid?.status === "ready" && !publisherForCurrentUid.profile?.enabled && (
              <div className={styles.choice}>
                <p className={styles.note}>{t.enableFirst}</p>
                {onManageProfile ? <button className="uiAction uiActionSecondary" type="button" onClick={() => {
                  if (dirty) confirmDiscard(onManageProfile); else onManageProfile();
                }}>
                  <Icon name="settings" />{t.manage}
                </button> : <Link className="uiAction uiActionSecondary" to="/profile?tab=public"><Icon name="settings" />{t.manage}</Link>}
              </div>
            )}

            {!listing && publisherForCurrentUid?.status === "ready" && publisherForCurrentUid.profile?.enabled && (
              <>
                <div className={styles.choice}>
                  <p className="uiSectionLabel">{t.publicProfile}</p>
                  <p className={styles.publisherName}>{publisherForCurrentUid.profile.displayName}</p>
                </div>
                {preview.error || !preview.replay ? (
                  <p className={styles.error} role="alert">{t.badGame}</p>
                ) : (
                  <>
                    <label className={styles.choice}>
                      <span className="uiSectionLabel">{t.publicTitle}</span>
                      <ComposingInput className="uiInput" limit={80} value={title} ref={titleRef} disabled={pending}
                        onCommit={(value) => { setCustomTitle(value); setError(null); }} />
                    </label>
                    <div className={styles.preview} role="group" aria-label={t.preview}>
                      <div className={styles.previewHeading}>
                        <span className="uiSectionLabel">{t.names}</span>
                      </div>
                      {[preview.replay.black, preview.replay.white].map((player, index) => <div className={styles.player} key={index}>
                        <span className={`${styles.stone} ${index === 0 ? styles.stoneBlack : styles.stoneWhite}`} aria-hidden="true" />
                        <span className="uiSrOnly">{index === 0 ? t.black : t.white}:</span>
                        <span className={styles.playerName} title={player.name}>{player.name}</span>
                        {player.kind === "human" && player.profileUid && <span className={styles.profileIcon} role="img" aria-label={t.included}><Icon name="profile" /></span>}
                      </div>)}
                      <p className={styles.access}>{t.exposure}</p>
                      {preview.replay.practice && <p className={styles.origin}>{t.start(preview.replay.practice.inheritedPly)}</p>}
                    </div>
                    <div className={styles.previewHeading}>
                      <span className="uiSectionLabel">{t.openAt}</span>
                      <span className={styles.moment}>{g.position(preview.openingPly, match.move_count)}</span>
                    </div>
                    {playback && <button className="uiAction uiActionNeutral" type="button" ref={chooseRef} disabled={pending}
                      onClick={() => { onMoveChange?.(opening); setPicking(true); }}>
                      <Icon name="replay" />{t.choose}
                    </button>}
                    <button className="uiAction uiActionPrimary" type="button" disabled={pending || !title.trim()}
                      onClick={() => void publish()}>
                      <Icon name="publish" />{pending ? t.publishing : t.publish}
                    </button>
                    <p className={styles.note}>{t.copies}</p>
                    <p className={styles.access}>{t.unverified}</p>
                  </>
                )}
              </>
            )}
          </>}
        </div>
      )}
    </section>
  );
}
