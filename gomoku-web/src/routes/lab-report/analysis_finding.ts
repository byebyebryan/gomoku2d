import type { AnalysisEntry } from "../../reports/analysis_report";

interface Finding {
  label: string;
  detail: string;
  alternatives?: string;
  explanation?: string;
}

function winningAttack(entry: AnalysisEntry): Finding {
  const start = entry.setup_corridor?.start_ply;
  const frame = entry.proof_details?.proof_frames.find((item) => item.ply === start);
  const side = entry.lethal_onset?.attacker;
  const move = frame?.move_played_notation?.trim();
  const identified = start != null && start > 0 && move && side && frame?.side_to_move === side;
  const marked = entry.proof_details?.proof_frames.find((item) =>
    item.side_to_move === entry.lethal_onset?.defender
    && item.markers.some(({ kinds }) => kinds.includes("confirmed_escape")));
  const escape = marked?.markers.find(({ kinds }) => kinds.includes("confirmed_escape"));
  const markerNote = marked && escape ? ` E marks ${escape.notation} as a reply to explore before move ${marked.ply}.` : "";
  return {
    label: "Winning attack",
    detail: identified ? `Move ${start} · ${side} started the winning sequence at ${move}` : "Winning sequence",
    explanation: `The analysis doesn’t identify a specific missed move.${markerNote}`,
  };
}

function forbiddenBlock(entry: AnalysisEntry): string | undefined {
  const onset = entry.lethal_onset;
  const ply = entry.critical_loser_ply;
  if (ply == null || onset?.prefix_ply !== ply + 1 || onset.kind !== "terminal_coverage"
    || onset.shape?.label !== "4" || !onset.shape.mechanisms?.includes("forbidden_cover")
    || onset.terminal_targets?.length !== 1) return;

  const frames = entry.proof_details?.proof_frames;
  const attack = frames?.find((frame) => frame.ply === onset.prefix_ply && frame.side_to_move === onset.attacker);
  const reply = frames?.find((frame) => frame.ply === onset.prefix_ply + 1 && frame.side_to_move === onset.defender);
  const target = onset.terminal_targets[0]!;
  const targetNotation = `${String.fromCharCode(65 + target.col)}${target.row + 1}`;
  const block = reply?.markers.find(({ kinds, notation }) =>
    notation === targetNotation && kinds.includes("threat") && kinds.includes("forbidden"));
  if (!attack?.move_played_notation || !block) return;
  return `${onset.attacker} played ${attack.move_played_notation} next. The only block was ${block.notation}, a forbidden move for ${onset.defender}.`;
}

export function analysisFinding(entry: AnalysisEntry): Finding {
  const { failure, critical_loser_ply: ply } = entry;
  if (entry.error) return { label: "Analysis error", detail: "The search couldn’t finish." };
  if (!failure || failure.mode === "unclear") {
    return { label: "Unclear", detail: "The search didn’t identify a turning point." };
  }

  // A corridor entry can have a confirmed classification without a single
  // missed reply. An escape marker on a different frame is not that reply.
  if (entry.root_cause === "corridor_entry" && failure.mode === "missed_escape"
    && ply == null && !failure.actual_notation
    && !failure.actual_move && failure.missed_candidates?.length === 0 && failure.confidence === "confirmed") {
    return winningAttack(entry);
  }

  if (ply == null && !failure.actual_notation && !failure.missed_candidates?.length) {
    return { label: "Incomplete record", detail: "No specific missed move recorded." };
  }

  const kind = {
    missed_immediate_win: "win",
    missed_immediate_response: "block",
    missed_imminent_response: "defense",
    missed_lethal_prevention: "defense",
    missed_escape: "escape",
  }[failure.mode];
  const certainty = failure.confidence === "possible" ? "Possible"
    : failure.confidence === "confirmed" ? "Confirmed" : "Unconfirmed";
  const move = failure.actual_notation?.trim();
  const candidates = failure.missed_candidates?.map(({ notation }) => notation).filter(Boolean);
  const detail = ply == null ? "No specific missed move identified."
    : move ? `Move ${ply} · ${failure.side} played ${move}` : `Move ${ply} · ${failure.side} to play`;
  const alternativeLabel = certainty === "Possible" ? "Possible alternative"
    : certainty === "Confirmed" ? "Alternative" : "Candidate move";
  const alternatives = candidates?.length
    ? `${alternativeLabel}${candidates.length > 1 ? "s" : ""} · ${candidates.join(", ")}`
    : undefined;
  return { label: `${certainty} ${kind}`, detail, alternatives, explanation: forbiddenBlock(entry) };
}

export function searchDetailsLabel(entry: AnalysisEntry): string {
  const time = `${entry.elapsed_ms.toLocaleString("en-US")} ms`;
  const details = entry.search_details;
  if (!details) return time;
  const count = (n: number, noun: string) => `${n.toLocaleString("en-US")} ${noun}${n === 1 ? "" : "s"}`;
  return [
    time,
    count(details.branch_probes, "probe"),
    count(details.search_nodes, "node"),
    `depth ${details.max_depth_reached}`,
  ].join(" · ");
}
