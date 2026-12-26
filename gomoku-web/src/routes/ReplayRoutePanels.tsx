import type React from "react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { Link } from "react-router-dom";

import { useMessages } from "../i18n/Language";
import { replay } from "../i18n/replay";
import { Board } from "../components/Board/Board";
import type { BoardViewModel } from "../board/board_model";
import type { LocalMatchResumeSeed } from "../game/local_match_store";
import { savedMatchPlayers, type SavedMatchV2 } from "../match/saved_match";
import {
  buildLocalReplayFrame,
  canResumeReplay,
  firstPlayableReplayPosition,
  nextReplayTurnMoveIndex,
  previousReplayTurnMoveIndex,
  replayResumeUndoFloor,
  replayPlayerName,
} from "../replay/local_replay";
import type { replayTimelineAnalysis } from "../replay/replay_analysis_overlays";
import { game } from "../i18n/game";
import { Icon } from "../ui/Icon";
import styles from "./ReplayRoute.module.css";

type ReplayFrame = ReturnType<typeof buildLocalReplayFrame>;
type ReplayTimelineAnalysis = ReturnType<typeof replayTimelineAnalysis>;

interface ReplayBoardPanelProps {
  announcePosition: boolean;
  model: BoardViewModel;
}

export function ReplayBoardPanel({ announcePosition, model }: ReplayBoardPanelProps) {
  return (
    <div className={styles.boardPanel}>
      <Board announcePosition={announcePosition} model={model} />
    </div>
  );
}

interface ReplayStatusPanelProps {
  announce: boolean;
  detail: string;
  label: string;
}

export function ReplayStatusPanel({ announce, detail, label }: ReplayStatusPanelProps) {
  const t = useMessages(replay);
  return (
    <section className={`${styles.deckSection} ${styles.statusSection}`}>
      <p className="uiSectionLabel">{t.status}</p>
      <p aria-atomic="true" aria-live={announce ? "polite" : "off"}
        className={styles.statusText} data-testid="replay-analysis-status">
        {label}
      </p>
      <p className={styles.statusDetail} data-testid="replay-analysis-detail">
        {detail}
      </p>
    </section>
  );
}

interface ReplayMatchPanelProps {
  frame: ReplayFrame;
  localDisplayName: string;
  match: SavedMatchV2;
  preserveNames?: boolean;
}

export function ReplayMatchPanel({ frame, localDisplayName, match, preserveNames = false }: ReplayMatchPanelProps) {
  const t = useMessages(replay);
  const g = useMessages(game);
  return (
    <section className={`${styles.deckSection} ${styles.matchSection}`}>
      <p className={`uiSectionLabel ${styles.matchLabel}`}>{t.game}</p>
      <div className={styles.metaRows}>
        <div className={styles.metaRow}>
          <span className={styles.metaLabel}>{t.rule}</span>
          <span className={styles.metaValue} data-testid="replay-rule">
            {g.variant(match.ruleset)}
          </span>
        </div>
        <div className={`${styles.metaRow} ${styles.moveRow}`} data-testid="replay-move-count">
          <span className={styles.metaLabel}>{t.move}</span>{" "}
          <span className={styles.metaValue}>{frame.moveIndex} / {match.move_count}</span>
        </div>
      </div>
      <div className={styles.playerRows}>
        {savedMatchPlayers(match).map(({ player, side }) => {
          const active = frame.status === "playing" && frame.currentPlayer === (side === "black" ? 1 : 2);
          const displayName = preserveNames ? player.display_name : replayPlayerName(player, localDisplayName);

          return (
            <article
              className={[
                styles.playerRow,
                side === "black" ? styles.playerRowBlack : styles.playerRowWhite,
                active ? styles.playerRowActive : "",
              ].join(" ").trim()}
              data-testid={`replay-player-row-${side}`}
              key={side}
            >
              <div className={styles.playerCopy}>
                <div className={styles.playerHead}>
                  <h2 className={styles.playerName} title={displayName}>
                    {preserveNames && player.profile_uid ? (
                      <Link to={`/player/?id=${encodeURIComponent(player.profile_uid)}`}>{displayName}</Link>
                    ) : displayName}
                  </h2>
                  <span
                    aria-label={player.kind === "human" ? t.player : t.bot}
                    className={styles.playerKindIcon}
                    role="img"
                  >
                    <Icon name={player.kind === "human" ? "human" : "bot"} />
                  </span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

interface ReplayPlaybackPanelProps {
  autoplaying: boolean;
  selectionOnly?: boolean;
  finishedExample?: boolean;
  resumeBotLabel: string;
  frame: ReplayFrame;
  match: SavedMatchV2;
  onResume: (seed: LocalMatchResumeSeed) => void;
  replayFloor: number;
  resumeCurrent?: () => void;
  resumePending?: boolean;
  setAutoplaying: Dispatch<SetStateAction<boolean>>;
  setMoveIndex: Dispatch<SetStateAction<number>>;
  timelineAnalysis: ReplayTimelineAnalysis;
  timelineStyle: React.CSSProperties;
}

export function ReplayPlaybackPanel({
  autoplaying,
  selectionOnly = false,
  finishedExample = false,
  resumeBotLabel,
  frame,
  match,
  onResume,
  replayFloor,
  resumeCurrent,
  resumePending = false,
  setAutoplaying,
  setMoveIndex,
  timelineAnalysis,
  timelineStyle,
}: ReplayPlaybackPanelProps) {
  const t = useMessages(replay);
  const g = useMessages(game);
  const setupId = useId();
  // The second line answers the player's first deliberate step back and
  // forward. Autoplay, seeking and a return from practice are silent.
  const atEnd = frame.moveIndex === match.move_count;
  const [beat, setBeat] = useState<"opening" | "back" | "reply" | "quiet">(
    finishedExample && atEnd ? "opening" : "quiet",
  );
  const line = beat === "opening" ? t.exampleOpening : beat === "reply" ? t.exampleReply : "";
  const exampleLine = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    if (beat === "reply") exampleLine.current?.scrollIntoView?.({ block: "nearest" });
  }, [beat]);
  const timeline = useRef<HTMLInputElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  // Clicking the same button after tabbing to it can leave :focus-visible
  // set, even when the click starts autoplay and the last step comes later.
  const pointerClick = useRef(false);
  useLayoutEffect(() => {
    // Before the browser blurs a newly disabled key target, move focus to
    // the slider. Holding Enter must not trigger a step in the other direction.
    if (!pointerClick.current && controls.current?.querySelector("button:disabled:focus-visible")) {
      timeline.current?.focus();
    }
  }, [frame.moveIndex]);
  const playable = canResumeReplay(frame, replayFloor);
  const firstPosition = firstPlayableReplayPosition(replayFloor);
  const hint = firstPosition >= match.move_count
    ? t.nonePlayable
    : frame.status === "playing"
      ? t.availableAfter(firstPosition)
      : t.goBack;

  return (
    <section className={`${styles.deckSection} ${styles.playbackSection}`}>
      <div className={styles.scrubber}>
        <div className={styles.playbackHeader}>
          {selectionOnly
            ? <p className="uiSectionLabel">{t.viewing(frame.moveIndex, match.move_count)}</p>
            : <p className={`uiSectionLabel ${styles.playbackLabel}`}>{t.playback}</p>}
          {finishedExample && t.exampleOpening && (
            <p ref={exampleLine} className={styles.exampleLine}
              data-opening={t.exampleOpening} data-reply={t.exampleReply}>
              <span role="status">{atEnd ? line : ""}</span>
            </p>
          )}
        </div>

        <div className={styles.timeline} data-testid="replay-timeline" style={timelineStyle}>
          <div aria-hidden="true" className={styles.timelineTrack}>
            {timelineAnalysis.analyzedStartPercent && timelineAnalysis.analyzedEndPercent ? (
              <span className={styles.timelineAnalyzed} data-testid="replay-timeline-analyzed" />
            ) : null}
            {timelineAnalysis.setupStartPercent && timelineAnalysis.setupEndPercent ? (
              <span className={styles.timelineSetup} data-testid="replay-timeline-setup-corridor" />
            ) : null}
            {timelineAnalysis.lethalTailStartPercent && timelineAnalysis.lethalTailEndPercent ? (
              <span className={styles.timelineLethalTail} data-testid="replay-timeline-lethal-tail" />
            ) : null}
            {timelineAnalysis.escapePercent ? (
              <span className={styles.timelineEscape} data-testid="replay-timeline-escape" />
            ) : null}
            {timelineAnalysis.lethalOnsetPercent ? (
              <span className={styles.timelineLethalOnset} data-testid="replay-timeline-lethal-onset" />
            ) : null}
          </div>
          <input
            ref={timeline}
            aria-label={t.timeline}
            aria-valuetext={t.timelineValue(frame.moveIndex, match.move_count)}
            className={styles.timelineInput}
            max={match.move_count}
            min={0}
            onChange={(event) => {
              setAutoplaying(false);
              setBeat("quiet");
              setMoveIndex(Number(event.target.value));
            }}
            type="range"
            value={frame.moveIndex}
          />
        </div>
      </div>

      <div
        ref={controls}
        className={styles.controlsRow}
        data-testid="replay-step-controls"
        onFocus={() => { pointerClick.current = false; }}
        onClickCapture={(event) => { pointerClick.current = event.detail > 0; }}
      >
        <button
          aria-label={t.prev2}
          disabled={frame.moveIndex === 0}
          title={t.prev2}
          className="uiAction uiActionNeutral uiActionIconOnly"
          onClick={() => {
            setAutoplaying(false);
            setBeat("quiet");
            setMoveIndex((current) => previousReplayTurnMoveIndex(current));
          }}
          type="button"
        >
          <Icon name="doublePrev" />
        </button>
        <button
          aria-label={t.prev}
          disabled={frame.moveIndex === 0}
          title={t.prev}
          className="uiAction uiActionNeutral uiActionIconOnly"
          onClick={() => {
            setAutoplaying(false);
            setBeat(atEnd && beat === "opening" && t.exampleOpening ? "back" : "quiet");
            setMoveIndex((current) => Math.max(0, current - 1));
          }}
          type="button"
        >
          <Icon name="prev" />
        </button>
        <button
          aria-label={autoplaying ? t.pause : t.autoplay}
          disabled={atEnd}
          title={autoplaying ? t.pause : t.autoplay}
          className="uiAction uiActionPrimary uiActionIconOnly"
          onClick={() => {
            setBeat("quiet");
            setAutoplaying((current) => !current);
          }}
          type="button"
        >
          <Icon name={autoplaying ? "pause" : "play"} />
        </button>
        <button
          aria-label={t.next}
          disabled={atEnd}
          title={t.next}
          className="uiAction uiActionNeutral uiActionIconOnly"
          onClick={() => {
            setAutoplaying(false);
            setBeat(beat === "back" && t.exampleReply ? "reply" : "quiet");
            setMoveIndex((current) => Math.min(match.move_count, current + 1));
          }}
          type="button"
        >
          <Icon name="next" />
        </button>
        <button
          aria-label={t.next2}
          disabled={atEnd}
          title={t.next2}
          className="uiAction uiActionNeutral uiActionIconOnly"
          onClick={() => {
            setAutoplaying(false);
            setBeat("quiet");
            setMoveIndex((current) => nextReplayTurnMoveIndex(current, match.move_count));
          }}
          type="button"
        >
          <Icon name="doubleNext" />
        </button>
      </div>

      {!selectionOnly && <div className={styles.replayActions}>
        {resumeCurrent && <button
          className={`uiAction uiActionPrimary ${styles.resumeAction}`}
          onClick={resumeCurrent}
          type="button"
        >
          <span className="uiActionLabel">{t.resume}</span>
        </button>}
        <div className={styles.resumeRow}>
          <button
            className={`uiAction uiActionSecondary ${styles.resumeAction}`}
            aria-describedby={setupId}
            disabled={resumePending || !playable}
            onClick={() => {
              onResume(resumeSeedFromFrame(match, frame));
            }}
            type="button"
          >
            <Icon className="uiIconDesktop" name="plus" />
            <span className="uiActionLabel">{t.playFromHere}</span>
          </button>
          <Link aria-label={t.learning} className="uiAction uiActionNeutral uiActionIconOnly" title={t.learning} to="/guide/">
            <Icon name="help" />
          </Link>
        </div>
        {playable ? <div id={setupId} className={styles.resumeSetup} role="group" aria-label={t.setup}>
          <p className="uiSectionLabel">{g.position(frame.moveIndex, match.move_count)}</p>
          <dl className={styles.resumeSeats}>
            <div><dt>{t.youPlay}</dt><dd>{frame.currentPlayer === 1 ? t.black : t.white}</dd></div>
            <div><dt>{t.bot}</dt><dd>{resumeBotLabel}</dd></div>
          </dl>
        </div> : <p id={setupId} className={styles.resumeHint}>{hint}</p>}
      </div>}
    </section>
  );
}

function resumeSeedFromFrame(match: SavedMatchV2, frame: ReplayFrame): LocalMatchResumeSeed {
  return {
    currentPlayer: frame.currentPlayer,
    moves: frame.moves.map((move) => ({ ...move })),
    undoFloor: replayResumeUndoFloor(match, frame),
    variant: match.ruleset,
  };
}
