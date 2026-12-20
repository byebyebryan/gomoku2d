import { useEffect, useId, useMemo, useRef, useState } from "react";

import { useMessages } from "../i18n/Language";
import { share } from "../i18n/share";
import type { SavedMatchV2 } from "../match/saved_match";
import { game } from "../i18n/game";
import { portableReplayFromSavedMatch, type PortableReplayV1 } from "../replay/portable_replay";
import { encodePortableReplayFragment } from "../replay/portable_replay_codec";
import { Icon } from "../ui/Icon";
import styles from "./ShareReplayPanel.module.css";

export function ShareReplayPanel({ match, moveIndex, source, open, onClose }: {
  match: SavedMatchV2;
  moveIndex: number;
  source?: PortableReplayV1;
  open: boolean;
  onClose: () => void;
}) {
  const t = useMessages(share);
  const g = useMessages(game);
  const [currentMoment, setCurrentMoment] = useState(true);
  const [genericNames, setGenericNames] = useState(false);
  const [includeProfiles, setIncludeProfiles] = useState(false);
  const [message, setMessage] = useState<"copied" | "manual" | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const profileHintId = useId();

  useEffect(() => {
    if (!open) return;
    setMessage(null);
    backRef.current?.focus({ preventScroll: true });
    backRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [open]);
  const preview = useMemo(() => {
    if (!open) return null;
    try {
      const original = source ?? portableReplayFromSavedMatch(match).replay;
      const players = [original.black, original.white].map((player, index) => {
        if (player.kind === "bot") return player;
        return {
          kind: "human" as const,
          name: genericNames ? `Player ${index + 1}` : player.name,
          ...(!genericNames && includeProfiles && player.profileUid ? { profileUid: player.profileUid } : {}),
        };
      });
      const replay: PortableReplayV1 = {
        ...original,
        black: players[0]!,
        white: players[1]!,
        viewPly: currentMoment ? moveIndex : match.move_count,
      };
      const fragment = encodePortableReplayFragment(replay);
      const url = new URL(`${import.meta.env.BASE_URL}replay/shared/`, window.location.origin);
      url.hash = fragment;
      const hasProfiles = [original.black, original.white].some((player) =>
        player.kind === "human" && Boolean(player.profileUid));
      return { replay, url: url.href, error: null, hasProfiles };
    } catch {
      return { replay: null, url: "", error: true, hasProfiles: false };
    }
  }, [currentMoment, genericNames, includeProfiles, match, moveIndex, open, source]);

  const hasHuman = preview?.replay && [preview.replay.black, preview.replay.white].some((player) => player.kind === "human");

  return (
    <section className={styles.section} aria-label={t.heading} hidden={!open} onKeyDown={(event) => {
      if (!event.nativeEvent.isComposing && event.keyCode !== 229 && event.key === "Escape") { event.preventDefault(); onClose(); }
    }}>
      <button className={`uiAction uiActionNeutral ${styles.back}`} type="button" ref={backRef} onClick={onClose}>
        <Icon name="back" /><span className="uiActionLabel">{t.backToReplay}</span>
      </button>
      <div className={styles.heading}>
        <Icon name="share" /><h2>{t.shareReplay}</h2>
      </div>
      {open && <div className={styles.body}>
        {moveIndex < match.move_count && <div className={styles.choice} role="group" aria-label={t.opening}>
          <p className="uiSectionLabel">{t.openAt}</p>
          <div className={styles.segments}>
            <button className={currentMoment ? "uiSegment uiSegmentActive" : "uiSegment"} type="button" aria-pressed={currentMoment}
              onClick={() => { setCurrentMoment(true); setMessage(null); }}>{g.position(moveIndex, match.move_count)}</button>
            <button className={!currentMoment ? "uiSegment uiSegmentActive" : "uiSegment"} type="button" aria-pressed={!currentMoment}
              onClick={() => { setCurrentMoment(false); setMessage(null); }}>{t.finalBoard}</button>
          </div>
        </div>}
        {hasHuman && <div className={styles.choice} role="group" aria-label={t.names}>
          <p className="uiSectionLabel">{t.names}</p>
          <div className={styles.segments}>
            <button className={!genericNames ? "uiSegment uiSegmentActive" : "uiSegment"} type="button" aria-pressed={!genericNames}
              onClick={() => { setGenericNames(false); setMessage(null); }}>{t.asPlayed}</button>
            <button className={genericNames ? "uiSegment uiSegmentActive" : "uiSegment"} type="button" aria-pressed={genericNames}
              aria-description={t.genericDetails}
              onClick={() => { setGenericNames(true); setMessage(null); }}>{t.generic}</button>
          </div>
        </div>}
        {hasHuman && <label className={styles.profileOption}>
          <span className={styles.optionCopy}>
            <span className={styles.optionLabel}>{t.profiles}</span>
            <span className={styles.optionState} id={profileHintId}>
              {genericNames ? t.genericOff : preview?.hasProfiles ? includeProfiles ? t.included : t.notIncluded : t.none}
            </span>
          </span>
          <input className={styles.checkbox} type="checkbox" aria-label={t.include} aria-describedby={profileHintId}
            checked={includeProfiles && !genericNames && Boolean(preview?.hasProfiles)} disabled={genericNames || !preview?.hasProfiles}
            onChange={(event) => { setIncludeProfiles(event.target.checked); setMessage(null); }} />
        </label>}
        {preview?.replay && <div className={styles.preview} role="group" aria-label={t.preview}>
          <div className={styles.previewHeading}>
            <span className="uiSectionLabel">{t.linkContent}</span>
            <span className={styles.moment}>{g.position(preview.replay.viewPly, match.move_count)}</span>
          </div>
          {[preview.replay.black, preview.replay.white].map((player, index) => <div className={styles.player} key={index}>
            <span className={`${styles.stone} ${index === 0 ? styles.stoneBlack : styles.stoneWhite}`} aria-hidden="true" />
            <span className="uiSrOnly">{index === 0 ? t.black : t.white}:</span>
            <span className={styles.playerName} title={player.name}>{player.name}</span>
            {player.kind === "human" && player.profileUid && <span className={styles.profileIcon} role="img" aria-label={t.profileIncluded}><Icon name="profile" /></span>}
          </div>)}
          {!hasHuman && <p className={styles.note}>{t.botNames}</p>}
          {hasHuman && genericNames && <p className={styles.note}>{t.genericNote}</p>}
          <p className={styles.access}>{t.linkAudience}</p>
        </div>}
        {preview?.error ? <p className={styles.error} role="alert">{t.cannotShare}</p> : <>
          <button className={`uiAction uiActionPrimary ${styles.copyButton}`} type="button" onClick={async () => {
            if (!preview?.url) return;
            try {
              await navigator.clipboard.writeText(preview.url);
              setMessage("copied");
            } catch {
              inputRef.current?.focus(); inputRef.current?.select();
              setMessage("manual");
            }
          }}><Icon name="copy" />{t.copyLink}</button>
          <label className={styles.linkField}>
            <span className="uiSectionLabel">{t.link}</span>
            <input ref={inputRef} className={`uiInput ${styles.linkInput}`} readOnly value={preview?.url ?? ""}
              onFocus={(event) => event.currentTarget.select()} spellCheck={false} />
          </label>
        </>}
        <p className={styles.message} role="status" aria-live="polite">{message && t[message]}</p>
      </div>}
    </section>
  );
}
