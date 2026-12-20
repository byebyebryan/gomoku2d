import { Link } from "react-router-dom";

import { LanguagePicker, useMessages } from "../i18n/Language";
import { rules } from "../i18n/rules";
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
  const t = useMessages(rules);
  useDocumentTitle(t.rules);

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.hero}>
          <div className={styles.headerRow}>
            <div>
              <p className="uiPageEyebrow">{t.lead}</p>
              <h1 className={styles.title}>{t.rules}</h1>
            </div>
            <nav className={styles.links} aria-label={t.links}>
              <LanguagePicker />
              <Link className="uiAction uiActionNeutral" to="/">
                <span className="uiActionLabel">{t.home}</span>
              </Link>
              <Link className="uiAction uiActionNeutral" to="/guide/">
                <span className="uiActionLabel">{t.guide}</span>
              </Link>
              <Link className="uiAction uiActionPrimary" to="/match/local">
                <span className="uiActionLabel">{t.play}</span>
              </Link>
            </nav>
          </div>
        </header>

        <div className={styles.content}>
          <section className={`${styles.panel} ${styles.freestylePanel}`}>
            <div className={styles.sectionIntro}>
              <p className="uiSectionLabel">{t.freestyle}</p>
              <h2>{t.five}</h2>
            </div>
            <div className={styles.freestyleBody}>
              <RuleDiagram
                label={t.fiveAlt}
                model={ruleModelFromCells(FREESTYLE_FIVE)}
              />
              <p>
                {t.intro}
              </p>
            </div>
          </section>

          <section className={`${styles.panel} ${styles.renjuPanel}`}>
            <div className={styles.sectionIntro}>
              <p className="uiSectionLabel">{t.renju}</p>
              <h2>{t.blackMoves}</h2>
              <p>
                {t.limits}
              </p>
              <p className={styles.note}>
                {t.note}
              </p>
            </div>
            <RuleFramePanel
              label={t.forbidden}
              frames={[
                {
                  id: "overline", label: t.overline,
                  alt: t.overlineAlt,
                  description: t.overlineText,
                  model: ruleModelFromCells(RENJU_OVERLINE),
                },
                {
                  id: "four", label: t.four,
                  alt: t.fourAlt,
                  description: t.fourText,
                  model: ruleModelFromCells(RENJU_DOUBLE_FOUR),
                },
                {
                  id: "three", label: t.three,
                  alt: t.threeAlt,
                  description: t.threeText,
                  model: ruleModelFromCells(RENJU_DOUBLE_THREE),
                },
              ]}
            />
            <article className={`${styles.renjuInsert} ${styles.legalThreatInsert}`}>
              <RuleDiagram
                label={t.fourThreeAlt}
                model={ruleModelFromCells(RENJU_LEGAL_FOUR_THREE)}
              />
              <div>
                <h3>{t.fourThree}</h3>
                <p>
                  {t.legal}
                </p>
              </div>
            </article>
            <article className={`${styles.renjuInsert} ${styles.trapInsert}`}>
              <RuleDiagram
                label={t.trapAlt}
                model={ruleModelFromCells(RENJU_FORBIDDEN_BLOCK_TRAP)}
              />
              <div>
                <h3>{t.trap}</h3>
                <p>
                  {t.trapText}
                </p>
              </div>
            </article>
          </section>

          <section className={`${styles.panel} ${styles.threatPanel}`}>
            <div className={styles.sectionIntro}>
              <p className="uiSectionLabel">{t.threats}</p>
              <h2>{t.real}</h2>
              <p>
                {t.definition}
              </p>
              <p className={styles.note}>
                {t.quiz}
              </p>
            </div>
            <div className={styles.complexThreatGrid}>
              <RuleSequenceExample
                label={t.blocked}
                frames={[
                  { id: "before", label: t.before, alt: t.blockedQuestion, model: ruleModelFromCells(BOXED_BRANCH) },
                  { id: "after", label: t.after, alt: t.blockedResult, model: ruleModelFromCells(BOXED_BRANCH_AFTER) },
                ]}
                title={t.blocked}
                text={t.blockedText}
                tone="quiet"
              />
              <RuleSequenceExample
                label={t.forbiddenNext}
                frames={[
                  { id: "before", label: t.before, alt: t.forbiddenQuestion, model: ruleModelFromCells(ILLEGAL_BRANCH) },
                  { id: "after", label: t.after, alt: t.forbiddenResult, model: ruleModelFromCells(ILLEGAL_BRANCH_AFTER) },
                ]}
                title={t.forbiddenNext}
                text={t.forbiddenText}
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
  id: string;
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
          <div key={frame.id} className={styles.frame}>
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
          <div key={frame.id} className={styles.frame}>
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
