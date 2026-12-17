import { Link } from "react-router-dom";

import { useDocumentTitle } from "../app/useDocumentTitle";
import type { BoardOverlay, BoardViewModel } from "../board/board_model";
import { Board } from "../components/Board/Board";
import type { CellStone } from "../game/types";

import styles from "./RulesRoute.module.css";

type RuleCell =
  | "black"
  | "blackWin"
  | "candidate"
  | "empty"
  | "forbidden"
  | "winningMove"
  | "white";

const RULE_BOARD_SIZE = 7;

const FREESTYLE_FIVE: RuleCell[][] = [
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "blackWin", "blackWin", "blackWin", "blackWin", "blackWin", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
];

const RENJU_OVERLINE: RuleCell[][] = [
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["black", "black", "black", "black", "forbidden", "black", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
];

const RENJU_DOUBLE_FOUR: RuleCell[][] = [
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "black", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "black", "empty", "empty", "empty"],
  ["empty", "black", "black", "forbidden", "black", "empty", "empty"],
  ["empty", "empty", "empty", "black", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
];

const RENJU_DOUBLE_THREE: RuleCell[][] = [
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "black", "black", "empty", "forbidden", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "black", "empty", "empty", "empty", "empty"],
  ["empty", "black", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
];

const RENJU_LEGAL_FOUR_THREE: RuleCell[][] = [
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "black", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "black", "empty", "empty", "empty"],
  ["empty", "black", "black", "winningMove", "black", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
];

const RENJU_FORBIDDEN_BLOCK_TRAP: RuleCell[][] = [
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "black", "empty", "black", "empty"],
  ["empty", "empty", "empty", "empty", "black", "black", "empty"],
  ["black", "white", "white", "white", "white", "forbidden", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
];

const BOXED_BRANCH: RuleCell[][] = [
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "black", "black", "candidate", "white", "empty"],
  ["empty", "empty", "empty", "black", "empty", "empty", "empty"],
  ["empty", "empty", "black", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
];

const BOXED_BRANCH_AFTER: RuleCell[][] = [
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "black", "black", "black", "white", "empty"],
  ["empty", "empty", "empty", "black", "empty", "empty", "empty"],
  ["empty", "empty", "black", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
];

const ILLEGAL_BRANCH: RuleCell[][] = [
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "black", "black", "candidate", "empty", "empty", "empty"],
  ["empty", "empty", "black", "empty", "black", "empty", "empty"],
  ["empty", "black", "empty", "empty", "black", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "black", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
];

const ILLEGAL_BRANCH_AFTER: RuleCell[][] = [
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  ["empty", "black", "black", "black", "forbidden", "empty", "empty"],
  ["empty", "empty", "black", "empty", "black", "empty", "empty"],
  ["empty", "black", "empty", "empty", "black", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "black", "empty", "empty"],
  ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
];

export function RulesRoute() {
  useDocumentTitle("Rules");

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.hero}>
          <div className={styles.headerRow}>
            <div>
              <p className="uiPageEyebrow">How to play</p>
              <h1 className={styles.title}>Rules</h1>
            </div>
            <nav className={styles.links} aria-label="Rules links">
              <Link className="uiAction uiActionNeutral" to="/">
                <span className="uiActionLabel">Home</span>
              </Link>
              <Link className="uiAction uiActionNeutral" to="/guide/">
                <span className="uiActionLabel">Guide</span>
              </Link>
              <Link className="uiAction uiActionPrimary" to="/match/local">
                <span className="uiActionLabel">Play</span>
              </Link>
            </nav>
          </div>
        </header>

        <div className={styles.content}>
          <section className={`${styles.panel} ${styles.freestylePanel}`}>
            <div className={styles.sectionIntro}>
              <p className="uiSectionLabel">Freestyle</p>
              <h2>Five in a row</h2>
            </div>
            <div className={styles.freestyleBody}>
              <RuleDiagram
                label="Black wins with five stones in a horizontal line."
                model={ruleModelFromCells(FREESTYLE_FIVE)}
              />
              <p>
                Black goes first. Take turns placing one stone on an empty intersection.
                In Freestyle, win by lining up five or more stones across, down or diagonally.
              </p>
            </div>
          </section>

          <section className={`${styles.panel} ${styles.renjuPanel}`}>
            <div className={styles.sectionIntro}>
              <p className="uiSectionLabel">Renju</p>
              <h2>Which moves can Black play?</h2>
              <p>
                White wins with five or more. Black wins with exactly five.
                Otherwise Black can’t make an overline (six or more), a double-four or a double-three.
              </p>
              <p className={styles.note}>
                Gomoku2D blocks forbidden moves and skips tournament openings.
                These diagrams show the top-left corner of the board. The board continues to
                the right and below. Unrelated stones are left out.
              </p>
            </div>
            <RuleFramePanel
              label="Renju forbidden move examples"
              frames={[
                {
                  label: "Overline",
                  alt: "Four black stones in a row, a forbidden gap, then one more black stone.",
                  description: "Filling the gap would make six in a row.",
                  model: ruleModelFromCells(RENJU_OVERLINE),
                },
                {
                  label: "Double-four",
                  alt: "The marked intersection joins two groups of three black stones.",
                  description: "Black would make a horizontal four and a vertical four.",
                  model: ruleModelFromCells(RENJU_DOUBLE_FOUR),
                },
                {
                  label: "Double-three",
                  alt: "Two black stones lie to the left of the mark and two lie diagonally below it.",
                  description: "Black would make two threes that can each grow into an open four.",
                  model: ruleModelFromCells(RENJU_DOUBLE_THREE),
                },
              ]}
            />
            <article className={`${styles.renjuInsert} ${styles.legalThreatInsert}`}>
              <RuleDiagram
                label="The green mark gives Black a horizontal four and a vertical three."
                model={ruleModelFromCells(RENJU_LEGAL_FOUR_THREE)}
              />
              <div>
                <h3>4+3 combo</h3>
                <p>
                  Black can make a four and a three in the same move. This combination is legal.
                </p>
              </div>
            </article>
            <article className={`${styles.renjuInsert} ${styles.trapInsert}`}>
              <RuleDiagram
                label="Four white stones in a row. Black occupies one end and the other is forbidden for Black."
                model={ruleModelFromCells(RENJU_FORBIDDEN_BLOCK_TRAP)}
              />
              <div>
                <h3>Trap</h3>
                <p>
                  White can win on the right. Blocking there would give Black a double-three,
                  so Black can’t play there.
                </p>
              </div>
            </article>
          </section>

          <section className={`${styles.panel} ${styles.threatPanel}`}>
            <div className={styles.sectionIntro}>
              <p className="uiSectionLabel">Renju threats</p>
              <h2>Only real threats count.</h2>
              <p>
                A four needs a way to reach exactly five. A three must be able to grow
                into an open four, with a winning move at either end. The move that
                makes the open four must itself be legal.
              </p>
              <p className={styles.note}>
                Count both threats even if White has a stronger one.
                In each example below, can Black play at the question mark?
              </p>
            </div>
            <div className={styles.complexThreatGrid}>
              <RuleSequenceExample
                label="Blocked branch"
                frames={[
                  { label: "Question", alt: "Can Black play between two black stones and a white stone on the right?", model: ruleModelFromCells(BOXED_BRANCH) },
                  { label: "Result", alt: "Black makes a diagonal three. White blocks the horizontal line.", model: ruleModelFromCells(BOXED_BRANCH_AFTER) },
                ]}
                title="Blocked branch"
                text="Yes. White blocks the right end, so the horizontal three can’t become an open four. Only the diagonal three counts."
                tone="quiet"
              />
              <RuleSequenceExample
                label="Forbidden continuation"
                frames={[
                  { label: "Question", alt: "Can Black join the horizontal pair and the diagonal pair near the left edge?", model: ruleModelFromCells(ILLEGAL_BRANCH) },
                  { label: "Result", alt: "Black plays at D3. Extending to E3 would make a forbidden double-four.", model: ruleModelFromCells(ILLEGAL_BRANCH_AFTER) },
                ]}
                title="Forbidden continuation"
                text="Yes. Extending left would hit the edge of the board. Extending right is forbidden. Only the diagonal three counts."
                tone="quiet"
              />
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

function RuleDiagram({ label, model }: { label: string; model: BoardViewModel }) {
  return (
    <div className={styles.diagram} aria-label={label} role="img">
      <Board decorative model={model} />
    </div>
  );
}

interface RuleFrame {
  label: string;
  alt: string;
  model: BoardViewModel;
}

function RuleFramePanel({
  frames,
  label,
}: {
  frames: Array<RuleFrame & { description: string }>;
  label: string;
}) {
  return (
    <article className={`${styles.example} ${styles.sequenceExample} ${styles.quietExample} ${styles.frameOnlyExample}`}>
      <div className={`${styles.frameGrid} ${styles.tripleFrameGrid}`} aria-label={label} role="group">
        {frames.map((frame) => (
          <div key={frame.label} className={styles.frame}>
            <RuleDiagram label={frame.alt} model={frame.model} />
            <p className={styles.frameLabel}>{frame.label}</p>
            <p>{frame.description}</p>
          </div>
        ))}
      </div>
    </article>
  );
}

function RuleSequenceExample({
  frames,
  label,
  text,
  title,
  tone = "default",
}: {
  frames: RuleFrame[];
  label: string;
  text: string;
  title: string;
  tone?: "default" | "quiet";
}) {
  const toneClass = tone === "quiet" ? styles.quietExample : "";

  return (
    <article className={`${styles.example} ${styles.sequenceExample} ${toneClass}`}>
      <div className={styles.frameGrid} aria-label={label} role="group">
        {frames.map((frame) => (
          <div key={frame.label} className={styles.frame}>
            <RuleDiagram label={frame.alt} model={frame.model} />
            <p className={styles.frameLabel}>{frame.label}</p>
          </div>
        ))}
      </div>
      <div>
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
    </article>
  );
}

function ruleModelFromCells(source: RuleCell[][]): BoardViewModel {
  const cells: CellStone[][] = source.map((row) =>
    row.map((cell) => {
      if (cell.startsWith("black")) {
        return 0;
      }
      if (cell.startsWith("white")) {
        return 1;
      }
      return null;
    }),
  );
  const forbiddenMoves = [];
  const overlays: BoardOverlay[] = [];

  for (const [rowIndex, row] of source.entries()) {
    for (const [colIndex, cell] of row.entries()) {
      const position = { row: rowIndex, col: colIndex };

      if (cell === "blackWin") {
        overlays.push({ cell: position, kind: "winningLine" });
      } else if (cell === "candidate") {
        overlays.push({ cell: position, kind: "analysis", marker: "question" });
      } else if (cell === "winningMove") {
        overlays.push({ cell: position, kind: "hint", role: "winning" });
      } else if (cell === "forbidden") {
        forbiddenMoves.push(position);
      }
    }
  }

  return {
    boardSize: RULE_BOARD_SIZE,
    forbiddenMoves,
    interaction: { kind: "readonly" },
    overlays,
    position: {
      cells,
      currentPlayer: 1,
      lastMove: null,
      moves: [],
      showSequenceNumbers: false,
      status: "playing",
    },
  };
}
