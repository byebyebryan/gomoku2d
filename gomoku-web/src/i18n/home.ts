import { DEV_SITE_LABEL } from "../app/links";
import { playerCatalog } from "./common";

export const home = playerCatalog({
  en: {
    author: "ByeByeBryan's",
    summary: "An old favorite, built properly.",
    footer: "Footer links",
    englishGroup: "",
    englishLink: (label: string) => label,
    source: "Source",
    privacy: "Privacy",
    terms: "Terms",
    dev: DEV_SITE_LABEL,
    changed: "Saved data changed in another tab. New history and settings in this tab will only stay for this session unless synced to your account.",
    noStorage: "Local saves are unavailable. You can keep playing, but new history and settings will only stay for this session unless synced to your account.",
  },
  "zh-Hans": {
    author: "ByeByeBryan",
    summary: "还是小时候那盘棋。",
    footer: "页脚链接",
    englishGroup: "英文",
    englishLink: (label) => `${label}（英文）`,
    source: "源码",
    privacy: "隐私",
    terms: "条款",
    dev: "开发站",
    changed: "其他标签页更新了本机数据。这个标签页里的新记录和设置若未同步到账号，刷新或关闭后就会丢失。",
    noStorage: "无法在本机保存。你可以继续下棋，但新记录和设置若未同步到账号，刷新或关闭标签页后就会丢失。",
  },
  laocheng: { summary: "这个五子棋本来是不能悔棋的。" },
});
