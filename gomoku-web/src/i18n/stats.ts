import { catalog, type Locale } from "./locale";

export const stats = catalog({
  en: {
    noDate: "Date unavailable",
    games: "Games",
    wins: "Wins",
    losses: "Losses",
    draws: "Draws",
    win: "Win",
    loss: "Loss",
    draw: "Draw",
    rate: "Win rate",
    gameCount: (count: number) => `${count} ${count === 1 ? "game" : "games"}`,
  },
  "zh-Hans": {
    noDate: "日期未知",
    games: "总局数",
    wins: "胜",
    losses: "负",
    draws: "和",
    win: "胜",
    loss: "负",
    draw: "和",
    rate: "胜率",
    gameCount: (count) => `${count} 盘`,
  },
});

export function winRateLabel(rate: number | null, locale: Locale): string {
  if (rate === null) return "—";
  return rate.toLocaleString(locale, {
    style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1,
  });
}
