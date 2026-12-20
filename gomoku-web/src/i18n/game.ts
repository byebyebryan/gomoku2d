import { botConfigSummary, botLabel, botPlayerName, customConfigForBot, type BotConfig } from "../core/bot_config";
import { replayPositionLabel, variantLabel } from "../replay/local_replay";
import { catalog } from "./locale";

const difficulty = { easy: "简单", normal: "普通", hard: "困难" };

function chineseDifficulty(config: BotConfig) {
  return config.mode === "custom" ? "自定义" : difficulty[config.preset];
}

// Only use these names for the active opponent and setup. Portable replays
// and saved games keep their original participant names in either language.
export const game = catalog({
  en: {
    noBoard: "Board unavailable",
    difficulty: botLabel,
    opponent: botPlayerName,
    summary: botConfigSummary,
    variant: variantLabel,
    position: replayPositionLabel,
    repeatedTitle: (title: string, row: number) => `${title} (row ${row})`,
    moveCount: (count: number) => `${count} ${count === 1 ? "move" : "moves"}`,
  },
  "zh-Hans": {
    noBoard: "无法显示棋盘",
    difficulty: chineseDifficulty,
    opponent: (config) => `电脑 · ${chineseDifficulty(config)}`,
    summary: (config) => {
      const custom = customConfigForBot(config);
      return [
        `D${custom.depth}`,
        custom.width === "full" ? "全部" : `W${custom.width}`,
        custom.scoring === "pattern" ? "棋形" : "简单",
        custom.extraPass === "corridor_proof" ? "验证" : null,
      ].filter(Boolean).join(" · ");
    },
    variant: (variant) => variant === "renju" ? "连珠规则" : "自由规则",
    repeatedTitle: (title, row) => `${title}（第 ${row} 行）`,
    position: (move, total) => {
      if (move == null || move === total) return "终局";
      return move === 0 ? "空棋盘" : `第 ${move} 手后`;
    },
    moveCount: (count) => `${count} 手`,
  },
});
