import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";

import {
  catalog, languages, locales, readLanguage, saveLanguage,
  type Catalog, type LanguageChoice, type LanguageId, type Locale,
} from "./locale";
import styles from "./Language.module.css";

interface LanguageState extends LanguageChoice {
  select: (language: LanguageId | null) => void;
}

const Language = createContext<LanguageState>({
  id: "en", automatic: true, temporary: false, select: () => {},
});

export function useLanguageId(): LanguageId {
  return useContext(Language).id;
}

export function useLocale(): Locale {
  return locales[useLanguageId()];
}

export function useMessages<T>(messages: Catalog<T>): T {
  return messages[useLanguageId()];
}

const labels = catalog({
  en: {
    language: "Interface language",
    automatic: "Use browser language",
    temporary: "Couldn’t save the language. This choice lasts until you reload.",
  },
  "zh-Hans": {
    language: "界面语言",
    automatic: "跟随浏览器",
    temporary: "语言设置未能保存，刷新前仍然有效。",
  },
});

// Keep the in-memory choice across a trip to Dev. A fresh Dev entry never
// accesses player storage. Language changes do not remount the router.
export function LanguageProvider({ player, initialLanguage, children }: {
  player: boolean;
  initialLanguage?: LanguageChoice | null;
  children: ReactNode;
}) {
  const [choice, setChoice] = useState(() => player ? initialLanguage ?? readLanguage() : null);
  if (player && !choice) setChoice(readLanguage());

  const locale = player && choice ? locales[choice.id] : "en";
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    return () => { document.documentElement.lang = "en"; };
  }, [locale]);

  if (!player || !choice) return children;
  return (
    <Language.Provider value={{ ...choice, select: (next) => setChoice(saveLanguage(next)) }}>
      {children}
    </Language.Provider>
  );
}

export function LanguageNotice() {
  const { id, temporary } = useContext(Language);
  return temporary ? <p role="status" className={styles.notice}>{labels[id].temporary}</p> : null;
}

export function LanguagePicker({ variant = "compact" }: { variant?: "home" | "settings" | "compact" }) {
  const { id, automatic, select } = useContext(Language);
  const t = labels[id];
  if (variant === "compact") {
    const target = languages.length === 2 && languages.find((language) => language.id !== id);
    if (target) {
      return (
        <button className={styles.switch} lang={target.locale} onClick={() => select(target.id)} type="button">
          {target.label}
        </button>
      );
    }
    return (
      <select
        aria-label={t.language}
        className={styles.switch}
        value={id}
        onChange={(event) => select(languages[event.currentTarget.selectedIndex].id)}
      >
        {languages.map((language) => (
          <option key={language.id} value={language.id} lang={language.locale}>{language.label}</option>
        ))}
      </select>
    );
  }
  const settings = variant === "settings";
  return (
    <div className={settings ? styles.settings : styles.home} role="group" aria-label={t.language}>
      {settings && <span>{t.language}</span>}
      <div className={styles.options}>
        {languages.map((language) => (
          <button
            aria-pressed={id === language.id && !(settings && automatic)}
            key={language.id}
            lang={language.locale}
            onClick={() => select(language.id)}
            type="button"
          >
            {language.label}
          </button>
        ))}
        {settings && (
          <button aria-pressed={automatic} onClick={() => select(null)} type="button">{t.automatic}</button>
        )}
      </div>
    </div>
  );
}
