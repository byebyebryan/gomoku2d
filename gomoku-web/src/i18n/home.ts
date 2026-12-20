import { DEV_SITE_LABEL } from "../app/links";
import { playerCatalog } from "./common";

export const home = playerCatalog({
  en: {
    author: "ByeByeBryan's",
    summary: "An old favorite, built properly.",
    footer: "Footer links",
    source: "Source",
    privacy: "Privacy",
    terms: "Terms",
    dev: DEV_SITE_LABEL,
    changed: "Saved data changed in another tab. New history and settings in this tab will only stay for this session unless synced to your account.",
    noStorage: "Local saves are unavailable. You can keep playing, but new history and settings will only stay for this session unless synced to your account.",
  },
  "zh-Hans": {
    author: "ByeByeBryan",
    summary: "和电脑下一盘五子棋，复盘时换一步试试。",
    footer: "页脚链接",
    source: "源码（英文）",
    privacy: "隐私（英文）",
    terms: "条款（英文）",
    dev: "开发站（英文）",
    changed: "其他标签页改动了本机数据。在这个标签页里，未同步到账号的新记录和设置只在本次打开期间保留。",
    noStorage: "无法在本机保存。你可以继续下棋，未同步到账号的新记录和设置只在本次打开期间保留。",
  },
});
