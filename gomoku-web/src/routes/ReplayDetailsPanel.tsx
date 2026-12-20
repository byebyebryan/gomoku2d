import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";

import { useMessages } from "../i18n/Language";
import { details } from "../i18n/details";
import type { DetailsOutcome } from "../replay/replay_library_actions";
import { game } from "../i18n/game";
import { library } from "../i18n/library";
import { LibraryActionError } from "../replay/replay_library_store";
import { SharingConflictError } from "../cloud/sharing_common";
import {
  ReplayTextError,
  privateMetadataCodePointCount,
  validatePrivateReplayMetadata,
  type PrivateReplayMetadata,
} from "../replay/private_replay_metadata";
import { Icon } from "../ui/Icon";
import styles from "./ShareReplayPanel.module.css";
import detailsStyles from "./ReplayDetailsPanel.module.css";

export interface ReplayDetailsBinding {
  kind: "private" | "public";
  value: PrivateReplayMetadata;
  onSave: (value: PrivateReplayMetadata, previous: PrivateReplayMetadata) => Promise<DetailsOutcome | void>;
  onCancel?: () => void;
  returnLabel?: string;
}

export interface ReplayDraftState {
  dirty: boolean;
  saving: boolean;
}

function sameDetails(left: PrivateReplayMetadata, right: PrivateReplayMetadata) {
  return left.title === right.title && left.note === right.note && left.opening_ply === right.opening_ply;
}

export function ReplayDetailsPanel({ binding, move, total, playback, draftState, onBack, onSaved }: {
  binding: ReplayDetailsBinding;
  move: number;
  total: number;
  playback: ReactNode;
  draftState: RefObject<ReplayDraftState | null>;
  onBack: () => void;
  onSaved: (message?: DetailsOutcome) => void;
}) {
  const t = useMessages(details);
  const g = useMessages(game);
  const l = useMessages(library);
  const [composing, setComposing] = useState(false);
  const isPublic = binding.kind === "public";
  const [original] = useState(binding.value);
  const [draft, setDraft] = useState(original);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<LibraryActionError["issue"] | "listingChanged" | "saveFailed" | null>(null);
  const failureText = failure === "saveFailed" || failure === "listingChanged" ? t[failure] : failure && l[failure];
  const backRef = useRef<HTMLButtonElement>(null);
  const mounted = useRef(false);
  const dirty = !sameDetails(original, draft);
  const defaultOpening = isPublic ? total : null;
  const titleLength = privateMetadataCodePointCount(draft.title.trim());
  const noteLength = privateMetadataCodePointCount(draft.note.replace(/\r\n?/g, "\n").trim());
  let validated: PrivateReplayMetadata | undefined;
  let validation = "";
  try {
    validated = validatePrivateReplayMetadata(draft, total);
    if (isPublic && !validated.title) validation = t.emptyTitle;
  } catch (error) {
    validation = error instanceof ReplayTextError ? t[error.issue] : t.check;
  }

  useLayoutEffect(() => {
    draftState.current = { dirty, saving };
    return () => { draftState.current = null; };
  }, [dirty, draftState, saving]);
  useEffect(() => {
    mounted.current = true;
    // Public editing initially opens at the top of the replay. Focusing the
    // control avoids jumping the mobile viewport down past the board.
    backRef.current?.focus({ preventScroll: true });
    if (!isPublic) backRef.current?.scrollIntoView?.({ block: "nearest" });
    return () => { mounted.current = false; };
  }, [isPublic]);

  return <section className={styles.section} aria-label={isPublic ? t.edit : t.heading}
    onCompositionStart={() => setComposing(true)}
    onCompositionEnd={() => setComposing(false)}
    onBlur={() => setComposing(false)}
    onKeyDown={(event) => {
      if (composing || event.nativeEvent.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") { event.preventDefault(); onBack(); }
    }}>
    <button className={`uiAction uiActionNeutral ${styles.back}`} type="button" ref={backRef} onClick={onBack} disabled={saving}>
      <Icon name="back" /><span className="uiActionLabel">{binding.returnLabel ?? t.backToReplay}</span>
    </button>
    <div className={styles.heading}>
      <Icon name={isPublic ? "publish" : "settings"} /><h2>{isPublic ? t.edit : t.heading}</h2>
    </div>
    <form className={styles.body} onSubmit={async (event) => {
      event.preventDefault();
      if (composing || !validated || validation || !dirty || saving) return;
      setSaving(true);
      setFailure(null);
      try {
        const message = await binding.onSave(validated, original);
        if (mounted.current) onSaved(message || undefined);
      } catch (error) {
        if (mounted.current) setFailure(error instanceof LibraryActionError ? error.issue
          : error instanceof SharingConflictError ? "listingChanged" : "saveFailed");
      } finally {
        if (mounted.current) setSaving(false);
      }
    }}>
      {isPublic && <p className={styles.note}>{t.changes}</p>}
      <label className={styles.choice}>
        <span className="uiSectionLabel">{isPublic ? t.publicTitle : t.privateTitle}</span>
        <input className="uiInput" value={draft.title} disabled={saving} placeholder={isPublic ? undefined : t.names}
          onChange={(event) => setDraft({ ...draft, title: event.currentTarget.value })} />
        {titleLength > 68 && <span className={detailsStyles.counter}>{t.count(titleLength, 80)}</span>}
      </label>
      {!isPublic && <label className={styles.choice}>
        <span className="uiSectionLabel">{t.privateNote}</span>
        <textarea className={`uiInput ${detailsStyles.note}`} rows={3} value={draft.note} disabled={saving}
          onChange={(event) => setDraft({ ...draft, note: event.currentTarget.value })} />
        {noteLength > 240 && <span className={detailsStyles.counter}>{t.count(noteLength, 280)}</span>}
      </label>}
      <div className={styles.choice} role="group" aria-label={t.opening}>
        <p className="uiSectionLabel">{t.openAt}</p>
        <p className={detailsStyles.opening} data-testid="replay-details-opening" aria-live="polite">
          {g.position(draft.opening_ply, total)}
        </p>
        <div className={detailsStyles.playback}>{playback}</div>
        <div className={styles.segments}>
          <button className="uiSegment" type="button" disabled={saving}
            onClick={() => setDraft({ ...draft, opening_ply: move })}>{t.useThis}</button>
          <button className="uiSegment" type="button" disabled={saving || draft.opening_ply === defaultOpening}
            aria-description={isPublic ? undefined : t.defaultDescription}
            onClick={() => setDraft({ ...draft, opening_ply: defaultOpening })}>{isPublic ? t.finalBoard : t.useDefault}</button>
        </div>
      </div>
      {(failureText || (dirty && !composing && validation)) && <p className={styles.error} role="alert">{failureText || validation}</p>}
      <button className={`uiAction uiActionPrimary ${styles.copyButton}`} type="submit" disabled={composing || !dirty || saving || !!validation}>
        <Icon name="save" />{saving ? t.saving : isPublic ? t.savePublic : t.saveDetails}
      </button>
    </form>
  </section>;
}
