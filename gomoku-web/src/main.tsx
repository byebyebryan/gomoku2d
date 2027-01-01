import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import { App, isDeveloperPath } from "./app/App";
import { preparePublicPlayer } from "./app/public_player_entry";
import { loadBoardFonts } from "./board/sequence_font";
import { takeLanguageFromUrl } from "./i18n/locale";
import { installReplayDraftNavigation } from "./routes/replay_draft_navigation";
import "./app/global.css";
import "./i18n/chinese.css";

function routerBasename(baseUrl: string): string | undefined {
  if (baseUrl === "/") {
    return undefined;
  }

  return baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
}

const basename = routerBasename(import.meta.env.BASE_URL);
preparePublicPlayer(window.location.pathname, basename);
await loadBoardFonts();

const root = document.getElementById("root");

if (!root) {
  throw new Error("missing #root mount");
}

const initialLanguage = isDeveloperPath(window.location.pathname, basename) ? null : takeLanguageFromUrl();

installReplayDraftNavigation();
ReactDOM.createRoot(root).render(
  <BrowserRouter basename={basename}>
    <App initialLanguage={initialLanguage} />
  </BrowserRouter>,
);
