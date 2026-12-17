export const PROJECT_SOURCE_URL = "https://github.com/byebyebryan/gomoku2d";
export const DEV_SITE_LABEL = "Dev site";
export const UI_DESIGN_ENTRY_PATH = "/dev/reviews/core-screens-062/";
export const UI_DESIGN_ENTRY_LABEL = "0.6.2 screen reference";

export const DEVELOPER_SECTIONS = [
  {
    to: "/visuals/",
    match: "/visuals/*",
    label: "Visual design",
    icon: "settings",
    description: "See how stones, hints and icons fit the pixel grid.",
  },
  {
    to: UI_DESIGN_ENTRY_PATH,
    match: "/dev/reviews/*",
    label: "UI design",
    icon: "replay",
    description: "Compare game screens across releases and read why they changed.",
  },
  {
    to: "/lab/",
    match: "/lab/*",
    label: "Bot lab",
    icon: "bot",
    description: "Compare bots, then trace a game back to a possible escape.",
  },
] as const;
