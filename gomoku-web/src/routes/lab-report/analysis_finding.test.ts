import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import type { PublishedAnalysisReport } from "../../reports/analysis_report";
import { analysisFinding, searchDetailsLabel } from "./analysis_finding";

const report: PublishedAnalysisReport = JSON.parse(readFileSync("../reports/lab/analysis-report.json", "utf8"));
const games = report.sections.flatMap((section) => section.entries);
const game = (index: number) => games.find((entry) => entry.match_report.match_index === index)!;

describe("analysis findings", () => {
  it("attributes every move to a recorded frame and keeps the supplied confidence", () => {
    for (const entry of games) {
      const finding = analysisFinding(entry);
      const failure = entry.failure!;
      const frames = entry.proof_details!.proof_frames;
      if (entry.critical_loser_ply == null) {
        const start = entry.setup_corridor!.start_ply;
        const attack = frames.find((frame) => frame.ply === start)!;
        expect(finding.label).toBe("Winning attack");
        expect(finding.detail).toBe(`Move ${start} · ${attack.side_to_move} started the winning sequence at ${attack.move_played_notation}`);
        expect(finding.alternatives).toBeUndefined();
        expect(finding.explanation).toContain("doesn’t identify a specific missed move");
      } else {
        const actual = frames.find((frame) => frame.ply === entry.critical_loser_ply)!;
        expect(finding.label).toMatch(failure.confidence === "possible" ? /^Possible / : /^Confirmed /);
        expect(finding.detail).toBe(`Move ${actual.ply} · ${actual.side_to_move} played ${actual.move_played_notation}`);
        for (const candidate of failure.missed_candidates!) {
          expect(finding.alternatives).toContain(candidate.notation);
        }
      }
    }
  });

  it("ties the only forbidden block to the target and the next two recorded moves", () => {
    const entry = game(65);
    expect(analysisFinding(entry)).toEqual({
      label: "Possible defense",
      detail: "Move 15 · Black played J8",
      alternatives: "Possible alternative · J3",
      explanation: "White played J3 next. The only block was J5, a forbidden move for Black.",
    });
    const onset = entry.lethal_onset!;
    for (const targets of [[], [{ row: 2, col: 1 }], [...onset.terminal_targets!, { row: 3, col: 1 }]]) {
      expect(analysisFinding({ ...entry, lethal_onset: { ...onset, terminal_targets: targets } }).explanation)
        .toBeUndefined();
    }
    expect(analysisFinding({ ...entry, proof_details: null }).explanation).toBeUndefined();
  });

  it("separates an escape marker from the summary and handles absent proof frames", () => {
    const entry = game(96);
    expect(analysisFinding(entry).explanation).toContain("E marks I7 as a reply to explore before move 16.");
    expect(analysisFinding({ ...entry, proof_details: null })).toEqual({
      label: "Winning attack",
      detail: "Winning sequence",
      explanation: "The analysis doesn’t identify a specific missed move.",
    });
    expect(analysisFinding({ ...entry, failure: { ...entry.failure!, missed_candidates: undefined } }).label)
      .toBe("Incomplete record");
  });

  it("leaves older records unconfirmed when confidence is missing", () => {
    const legacy = game(65);
    const finding = analysisFinding({ ...legacy, failure: { ...legacy.failure!, confidence: undefined } });
    expect(finding.label).toBe("Unconfirmed defense");
    expect(finding.alternatives).toBe("Candidate move · J3");
    expect(analysisFinding({ ...legacy, failure: null }).label).toBe("Unclear");
    expect(analysisFinding({ ...legacy, error: "Invalid trace" }).label).toBe("Analysis error");
  });

  it("describes the available search work and uses singular counts", () => {
    const entry = game(96);
    expect(searchDetailsLabel(entry)).toBe("4,249 ms · 1 probe · 1 node · depth 0");
    expect(searchDetailsLabel({ ...entry, search_details: null })).toBe("4,249 ms");
  });
});
