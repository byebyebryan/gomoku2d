import { Component, Suspense, lazy, useState, type ReactNode } from "react";
import { matchRoutes, useLocation } from "react-router-dom";

import { LanguageNotice, LanguagePicker, LanguageProvider, useMessages } from "../i18n/Language";
import type { LanguageChoice } from "../i18n/locale";
import { shell } from "../i18n/shell";
import { createUndoStory, UndoStory } from "./UndoStory";
import { useDiscovery } from "./discovery";
import { PageLoading } from "./PageLoading";
import { useDocumentTitle } from "./useDocumentTitle";
import styles from "./App.module.css";

const PlayerApp = lazy(async () => ({ default: (await import("./PlayerApp")).PlayerApp }));
const DeveloperApp = lazy(async () => ({
  default: (await import("../developer/DeveloperApp")).DeveloperApp,
}));
const publicRoutes = [{ path: "/dev/*" }, { path: "/lab/*" }, { path: "/visuals/*" }];

export function isDeveloperPath(pathname: string, basename?: string) {
  return matchRoutes(publicRoutes, { pathname }, basename) !== null;
}

function Recovery() {
  const t = useMessages(shell);
  useDocumentTitle(t.unavailable);
  return (
    <main className={styles.recovery}>
      <h1>{t.unavailable}</h1>
      <p>{t.recovery}</p>
      <div>
        <button className="uiAction uiActionPrimary" onClick={() => window.location.reload()} type="button">{t.reload}</button>
        <a className="uiAction uiActionNeutral" href={import.meta.env.BASE_URL}>{t.home}</a>
      </div>
      <LanguagePicker />
      <LanguageNotice />
    </main>
  );
}

class PageRecovery extends Component<{ pathname: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previous: Readonly<{ pathname: string }>) {
    if (this.state.failed && previous.pathname !== this.props.pathname) this.setState({ failed: false });
  }

  render() {
    return this.state.failed ? <Recovery /> : this.props.children;
  }
}

// Keep this entry free of game/cloud/profile imports. Unmounting the player UI
// unsubscribes controllers; their singleton stores and in-flight promises survive.
// Returning remounts the controllers, which re-evaluate pending synchronization.
export function App({ initialLanguage }: { initialLanguage?: LanguageChoice | null }) {
  const { pathname } = useLocation();
  const [undoStory] = useState(createUndoStory);
  useDiscovery(pathname);
  const developer = isDeveloperPath(pathname);
  return (
    <LanguageProvider player={!developer} initialLanguage={initialLanguage}>
      <Suspense fallback={<PageLoading />}>
        {developer ? <DeveloperApp /> : (
          <PageRecovery pathname={pathname}>
            <UndoStory value={undoStory}>
              <PlayerApp />
            </UndoStory>
          </PageRecovery>
        )}
      </Suspense>
    </LanguageProvider>
  );
}
