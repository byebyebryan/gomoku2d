import { useEffect, useState } from "react";

import { presetForLabSpec, type BotPresetId } from "../core/bot_config";
import {
  type AnalysisEntry,
  type AnalysisSection,
  type PublishedAnalysisReport,
} from "../reports/analysis_report";
import { displayBotSpec } from "../reports/bot_report";
import { analysisFinding, searchDetailsLabel } from "./lab-report/analysis_finding";
import { ProofFrames } from "./lab-report/AnalysisProofFrames";

import styles from "./ReportRoute.module.css";

export function AnalysisReportContent({
  report,
  initialMatchPath = null,
}: {
  report: PublishedAnalysisReport;
  initialMatchPath?: string | null;
}) {
  useEffect(() => {
    if (!initialMatchPath) return undefined;

    const frame = window.requestAnimationFrame(() => {
      const target = Array.from(
        document.querySelectorAll<HTMLElement>("[data-analysis-match-path]"),
      ).find((element) => element.dataset.analysisMatchPath === initialMatchPath);
      target?.scrollIntoView({ block: "center", behavior: "smooth" });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [initialMatchPath, report]);

  return (
    <section
      aria-labelledby="lab-report-tab-analysis"
      className={`${styles.panel} ${styles.entrantWorkbench} ${styles.analysisWorkbench}`}
      data-view="analysis"
      id="lab-report-panel-analysis"
      role="tabpanel"
    >
      <div className={styles.headerRow}>
        <div>
          <h2>Turning points</h2>
          <p className={styles.reportNote}>
            Each finding describes a turning point. Some suggest a move the defender could
            have tried. Others show how the winning attack began. Open a game and follow
            the boards backward from the final move.
          </p>
        </div>
      </div>
      <div className={styles.entrantGrid}>
        {report.sections.map((section) => {
          const sectionHasInitialMatch = section.entries.some(
            (entry) => entry.path === initialMatchPath,
          );
          return (
            <AnalysisPairRow
              key={section.label}
              section={section}
              defaultOpen={sectionHasInitialMatch}
              defaultOpenFirstGame={false}
              initialMatchPath={initialMatchPath}
            />
          );
        })}
      </div>
    </section>
  );
}

function AnalysisPairRow({
  section,
  defaultOpen,
  defaultOpenFirstGame,
  initialMatchPath,
}: {
  section: AnalysisSection;
  defaultOpen: boolean;
  defaultOpenFirstGame: boolean;
  initialMatchPath: string | null;
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [renderGames, setRenderGames] = useState(defaultOpen);
  const title = analysisPairTitle(section);
  const findingCount = section.entries.filter((entry) => entry.failure).length;

  useEffect(() => {
    if (!defaultOpen) {
      return;
    }
    setIsOpen(true);
    setRenderGames(true);
  }, [defaultOpen]);

  return (
    <details
      className={styles.entrantRow}
      onToggle={(event) => {
        const nextOpen = event.currentTarget.open;
        setIsOpen(nextOpen);
        if (nextOpen) {
          setRenderGames(true);
        }
      }}
      open={isOpen}
    >
      <summary>
        <span className={`${styles.entryTitle} ${styles.analysisPairTitle}`}>
          <span className={styles.analysisPairLine}>
            <strong className={`${styles.analysisPairName} ${presetClassName(title.firstPreset)}`}>
              {title.firstName}
            </strong>
            <span className={styles.analysisRowValue}>{title.firstConfig}</span>
          </span>
          <span className={styles.analysisPairLine}>
            <strong className={`${styles.analysisPairName} ${presetClassName(title.secondPreset)}`}>
              {title.secondName}
            </strong>
            <span className={styles.analysisRowValue}>{title.secondConfig}</span>
          </span>
        </span>
        <SummaryMetric label="Games" value={`${section.analyzed}/${section.total}`} />
        <SummaryMetric label="Findings" value={`${findingCount}`} />
        <SummaryMetric label="Unclear" value={`${section.summary.unclear}`} />
        <SummaryMetric label="Errors" value={`${section.failed}`} />
      </summary>
      {renderGames ? (
        <div className={styles.matchList}>
          {section.entries.map((entry, index) => (
            <AnalysisGameRow
              key={`${section.label}-${entry.match_report.match_index}`}
              entry={entry}
              pair={section}
              defaultOpen={
                entry.path === initialMatchPath || (defaultOpenFirstGame && index === 0)
              }
            />
          ))}
        </div>
      ) : null}
    </details>
  );
}

function AnalysisGameRow({
  entry,
  pair,
  defaultOpen,
}: {
  entry: AnalysisEntry;
  pair: AnalysisSection;
  defaultOpen: boolean;
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [renderDetails, setRenderDetails] = useState(defaultOpen);
  const title = entryTitle(entry, pair);
  const finding = analysisFinding(entry);

  useEffect(() => {
    if (!defaultOpen) {
      return;
    }
    setIsOpen(true);
    setRenderDetails(true);
  }, [defaultOpen]);

  return (
    <details
      className={styles.match}
      data-analysis-match-path={entry.path}
      onToggle={(event) => {
        const nextOpen = event.currentTarget.open;
        setIsOpen(nextOpen);
        if (nextOpen) {
          setRenderDetails(true);
        }
      }}
      open={isOpen}
    >
      <summary>
        <span className={styles.entryTitle}>
          <strong>{title.match}</strong>
          <span className={styles.analysisSideList}>
            {title.players.map((player) => (
              <span className={styles.analysisSideLine} key={`${player.side}-${player.config}`}>
                <span className={styles.analysisSideTag}>({player.side})</span>
                <span className={styles.analysisRowValue}>
                  {player.config}
                  {player.won ? <span className={styles.analysisWinnerBadge}> (Won)</span> : null}
                </span>
              </span>
            ))}
          </span>
        </span>
        <SummaryMetric label="Finding" value={finding.label} />
        <SummaryMetric label="Winning threat" value={lethalOnsetLabel(entry.lethal_onset)} />
        <SummaryMetric label="Setup moves" value={setupCorridorSummaryLabel(entry.setup_corridor)} />
        <SummaryMetric label="Moves" value={`${entry.match_report.move_count}`} />
      </summary>
      {renderDetails ? (
        <div className={styles.details}>
          <div className={styles.detailGrid}>
            <DetailCard label="Turning point" value={finding.detail} />
            <DetailCard label="Search details" value={searchDetailsLabel(entry)} />
          </div>
          {finding.alternatives && <p className={styles.reportNote}>{finding.alternatives}</p>}
          {finding.explanation && <p className={styles.reportNote}>{finding.explanation}</p>}
          <ProofFrames entry={entry} />
        </div>
      ) : null}
    </details>
  );
}

function SummaryMetric({ label, value }: { label: string; value: string }) {
  return (
    <span className={styles.metric} data-label={label}>
      <span>{label}</span>
      <strong>{value}</strong>
    </span>
  );
}

function DetailCard({ label, value }: { label: string; value: string }) {
  return (
    <span className={styles.miniCard}>
      <span>{label}</span>
      <strong>{value}</strong>
    </span>
  );
}

function entryTitle(entry: AnalysisEntry, pair: AnalysisSection): {
  match: string;
  players: Array<{
    config: string;
    side: "BLACK" | "WHITE";
    won: boolean;
  }>;
} {
  const entrants = [pair.entrant_a, pair.entrant_b];
  return {
    match: `Game ${entry.match_report.match_index}`,
    players: entrants.map((entrant) => ({
      config: cleanBotName(entrant),
      side: sideForEntrant(entry, entrant),
      won: entrantWon(entry, entrant),
    })),
  };
}

function sideForEntrant(entry: AnalysisEntry, entrant: string): "BLACK" | "WHITE" {
  return sameBotSpec(entrant, entry.match_report.white) ? "WHITE" : "BLACK";
}

function entrantWon(entry: AnalysisEntry, entrant: string): boolean {
  if (entry.match_report.result === "black_won") {
    return sameBotSpec(entrant, entry.match_report.black);
  }
  if (entry.match_report.result === "white_won") {
    return sameBotSpec(entrant, entry.match_report.white);
  }
  return sameBotSpec(entrant, entry.match_report.winner ?? "");
}

function sameBotSpec(left: string, right: string): boolean {
  return left.replace(/_/g, "+") === right.replace(/_/g, "+");
}

function analysisPairTitle(section: AnalysisSection): {
  firstName: string;
  firstConfig: string;
  firstPreset: BotPresetId | null;
  secondName: string;
  secondConfig: string;
  secondPreset: BotPresetId | null;
} {
  const [firstName, secondName] = section.label.split(/\s+vs\s+/i);
  return {
    firstName: firstName || "Bot",
    firstConfig: cleanBotName(section.entrant_a),
    firstPreset: presetForLabSpec(section.entrant_a),
    secondName: secondName || "Opponent",
    secondConfig: cleanBotName(section.entrant_b),
    secondPreset: presetForLabSpec(section.entrant_b),
  };
}

function cleanBotName(value: string): string {
  return displayBotSpec(value.replace(/_/g, "+"));
}

function presetClassName(preset: BotPresetId | null): string {
  switch (preset) {
    case "easy":
      return styles.presetEasy;
    case "hard":
      return styles.presetHard;
    case "normal":
      return styles.presetNormal;
    default:
      return "";
  }
}

function lethalOnsetLabel(onset: AnalysisEntry["lethal_onset"]): string {
  if (!onset) {
    return "-";
  }
  const shape = lethalOnsetShapeLabel(onset);
  return shape ? `${onset.prefix_ply} · ${shape}` : `${onset.prefix_ply}`;
}

function lethalOnsetShapeLabel(onset: AnalysisEntry["lethal_onset"]): string | null {
  const label = onset?.shape?.label?.trim();
  if (!label) {
    return null;
  }
  const mechanisms = onset?.shape?.mechanisms ?? [];
  const forbidden = mechanisms.includes("forbidden_cover");
  const multiRoute = mechanisms.includes("multi_route");
  if (
    label === "4" &&
    onset?.kind === "terminal_coverage" &&
    multiRoute &&
    (onset.terminal_targets?.length ?? 0) >= 2
  ) {
    return "open four";
  }
  if (forbidden && !multiRoute) {
    return label === "4" ? "no legal block" : "forbidden reply";
  }
  return label.replace(/(\d)x(?=\d)/g, "$1+");
}

function setupCorridorSummaryLabel(interval: AnalysisEntry["setup_corridor"]): string {
  if (!interval) return "—";
  const { start_ply, end_ply } = interval;
  const count = end_ply - start_ply + 1;
  return count === 1 ? `Move ${start_ply}` : `${start_ply}–${end_ply} · ${count} moves`;
}
