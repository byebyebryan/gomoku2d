import type { ReplayAnalysisFailure, ReplayAnalysisSide } from "../replay/replay_analysis_protocol";
import { catalog } from "./locale";

const stone = { Black: "黑棋", White: "白棋" };

function englishFinding(failure: ReplayAnalysisFailure, shape: string | null) {
  if (failure.mode === "unclear" || failure.confidence === "unclear") return "Unconfirmed finding";
  const prefix = failure.confidence === "possible" ? "Possible" : "Missed";
  const kind = {
    missed_immediate_win: "win",
    missed_immediate_response: "block",
    missed_imminent_response: "defense",
    missed_lethal_prevention: "defense",
    missed_escape: "escape",
  }[failure.mode];
  return `${prefix} ${kind}${shape ? ` · ${shape}` : ""}`;
}

function chineseFinding(failure: ReplayAnalysisFailure, shape: string | null) {
  if (failure.mode === "unclear" || failure.confidence === "unclear") return "尚未确认";
  const possible = failure.confidence === "possible";
  const finding = {
    missed_immediate_win: possible ? "这里可能有胜着" : "错过胜着",
    missed_immediate_response: possible ? "这里可能挡得住" : "漏挡了一手",
    missed_imminent_response: possible ? "这里可能有防守办法" : "错过防守机会",
    missed_lethal_prevention: possible ? "这里可能有防守办法" : "错过防守机会",
    missed_escape: possible ? "也许能破掉这一路" : "错过化解这一路的机会",
  }[failure.mode];
  return shape ? `${finding} · ${shape}` : finding;
}

function englishLine(failure: ReplayAnalysisFailure, candidates: string[]) {
  const actual = failure.actual_notation ? `Played ${failure.actual_notation}` : "Review the actual line";
  if (!candidates.length) return actual;
  const offer = {
    missed_immediate_win: "Win",
    missed_immediate_response: "Response",
    missed_imminent_response: "Response",
    missed_lethal_prevention: "Answer",
    missed_escape: "Escape",
    unclear: "Candidate",
  }[failure.mode];
  const list = candidates.length <= 2
    ? candidates.join(" or ")
    : `${candidates.slice(0, 2).join(", ")} +${candidates.length - 2}`;
  return `${actual} · ${offer}: ${list}`;
}

function chineseLine(failure: ReplayAnalysisFailure, candidates: string[]) {
  const actual = failure.actual_notation ? `实战下在 ${failure.actual_notation}` : "回看实战走法";
  if (!candidates.length) return actual;
  const offer = {
    missed_immediate_win: "胜着",
    missed_immediate_response: "应对",
    missed_imminent_response: "应对",
    missed_lethal_prevention: "防守",
    missed_escape: "化解这一路",
    unclear: "可考虑",
  }[failure.mode];
  const list = candidates.length <= 2
    ? candidates.join(" 或 ")
    : `${candidates.slice(0, 2).join("、")} 等 ${candidates.length} 处`;
  return `${actual} · ${offer} ${list}`;
}

export const verdict = catalog({
  en: {
    turn: (side: ReplayAnalysisSide) => `${side} to move`,
    win: (side: ReplayAnalysisSide) => `${side} wins`,
    forced: (side: ReplayAnalysisSide) => `${side} can force a win`,
    draw: "Draw",
    drawDetail: "Only games with a winner get a tactical analysis.",
    analyzing: "Analyzing the finish…",
    looking: "Looking for a turning point",
    checking: (move: number) => `Checking move ${move}`,
    unclear: "No clear answer",
    unsupported: "Analysis unavailable",
    error: "Analysis failed",
    inconclusive: "The search couldn’t pinpoint where the game turned.",
    canReplay: "You can still replay the game.",
    sequence: "Winning sequence",
    escape: (side: ReplayAnalysisSide) => `${side} has an escape`,
    breaks: "Breaks this forcing line.",
    possible: (side: ReplayAnalysisSide) => `${side} may escape`,
    uncertain: "The search couldn’t rule out this defense.",
    noEscape: "No escape found in this line.",
    setup: "Setup corridor",
    starts: (move: number) => `Starts at move ${move}`,
    three: "Three",
    four: "Four",
    openFour: "Open four",
    shape: (code: string) => code.replace(/x/g, "+"),
    forbidden: (shape: string, four: boolean) => `${shape} · forbidden ${four ? "block" : "reply"}`,
    combo: (shape: string) => `${shape} combo`,
    finding: englishFinding,
    line: englishLine,
  },
  "zh-Hans": {
    turn: (side) => `轮到${stone[side]}`,
    win: (side) => side === "Black" ? "黑胜" : "白胜",
    forced: (side) => `${stone[side]}有必胜走法`,
    draw: "和棋",
    drawDetail: "只分析分出胜负的对局。",
    analyzing: "正在分析收官…",
    looking: "正在找这盘棋的转折点",
    checking: (move) => `正在检查第 ${move} 手`,
    unclear: "尚无定论",
    unsupported: "暂时无法分析",
    error: "分析失败",
    inconclusive: "这次计算没能确定哪一手改变了局势。",
    canReplay: "仍可回放整盘棋。",
    sequence: "获胜过程",
    escape: (side) => `${stone[side]}能化解这一路`,
    breaks: "这手能打断当前的连续进攻。",
    possible: (side) => `${stone[side]}也许能挡住`,
    uncertain: "这手能否守住，计算还不能确定。",
    noEscape: "沿这一路，暂时没找到守住的办法。",
    setup: "进攻铺垫",
    starts: (move) => `从第 ${move} 手开始`,
    three: "三",
    four: "四",
    openFour: "活四",
    shape: (code) => {
      if (code === "4x3") return "四三（4 + 3）";
      if (code === "4x4") return "双四（4 + 4）";
      if (code === "3x3") return "双三（3 + 3）";
      return code.replace(/x/g, " + ");
    },
    forbidden: (shape, four) => `${shape} · ${four ? "挡点是禁手" : "应着是禁手"}`,
    combo: (shape) => shape,
    finding: chineseFinding,
    line: chineseLine,
  },
});
