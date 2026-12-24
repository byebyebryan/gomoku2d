import { useContext, useEffect, useRef } from "react";
import { Link } from "react-router-dom";

import { UndoStory } from "../app/UndoStory";
import { aboutLaocheng } from "../i18n/laocheng";
import { LanguagePicker, useLanguageId, useMessages } from "../i18n/Language";
import { home } from "../i18n/home";
import { shell } from "../i18n/shell";
import { PROJECT_SOURCE_URL } from "../app/links";
import { useDocumentTitle } from "../app/useDocumentTitle";
import { APP_VERSION } from "../app/version";
import { Icon } from "../ui/Icon";
import styles from "./HomeRoute.module.css";

export function HomeRoute() {
  const t = useMessages(home);
  const language = useLanguageId();
  const story = useContext(UndoStory);
  const dialog = useRef<HTMLDialogElement>(null);
  const about = language === "laocheng" ? aboutLaocheng : null;
  useEffect(() => story?.readHome(language), [language, story]);
  const { gameTitle } = useMessages(shell);
  useDocumentTitle(undefined, t.summary);

  const developer = <Link to="/dev/" aria-label={t.englishLink(t.dev)}>{t.dev}</Link>;

  return (
    <main className={styles.page}>
      <section className={styles.hero}>
        <p className="uiPageEyebrow">{t.author}</p>
        <h1 className={styles.title} data-language={language}>{gameTitle}</h1>
        <p className={styles.summary}>{t.summary}</p>
        <div className={styles.actions}>
          <Link className="uiAction uiActionPrimary" to="/match/local">
            <Icon className="uiIconDesktop" name="play" />
            <span className="uiActionLabel">{t.play}</span>
          </Link>
          <Link className="uiAction uiActionSecondary" to="/profile">
            <Icon className="uiIconDesktop" name="profile" />
            <span className="uiActionLabel">{t.profile}</span>
          </Link>
          <Link className="uiAction uiActionSecondary" to="/settings">
            <Icon className="uiIconDesktop" name="settings" />
            <span className="uiActionLabel">{t.settings}</span>
          </Link>
        </div>
        <div className={styles.footer}>
          <div className={styles.preferences}>
            <p className={styles.version}>{APP_VERSION}</p>
            <LanguagePicker variant="home" />
          </div>
          <nav className={styles.footerLinks} aria-label={t.footer}>
            <span className={styles.footerLinkGroup}>
              <Link to="/rules/">{t.rules}</Link>
              <span aria-hidden="true">/</span>
              <Link to="/guide/">{t.guide}</Link>
              <span aria-hidden="true">/</span>
              <Link to="/guide/#examples">{t.examples}</Link>
              {about && (
                <>
                  <span aria-hidden="true">/</span>
                  <button className={styles.about} aria-haspopup="dialog" type="button" onClick={() => {
                    dialog.current?.showModal();
                    dialog.current?.scrollTo(0, 0);
                  }}>{about.title}</button>
                </>
              )}
              {!t.englishGroup && <><span aria-hidden="true">/</span>{developer}</>}
            </span>
            <span className={styles.footerLinkGroup}>
              {t.englishGroup && (
                <>
                  <span aria-hidden="true" className={styles.groupLabel}>{t.englishGroup}</span>
                  {developer}
                  <span aria-hidden="true">/</span>
                </>
              )}
              <a href={PROJECT_SOURCE_URL} rel="noreferrer" target="_blank" aria-label={t.englishLink(t.source)}>
                {t.source}
              </a>
              <span aria-hidden="true">/</span>
              <Link to="/privacy/" aria-label={t.englishLink(t.privacy)}>{t.privacy}</Link>
              <span aria-hidden="true">/</span>
              <Link to="/terms/" aria-label={t.englishLink(t.terms)}>{t.terms}</Link>
            </span>
          </nav>
        </div>
      </section>
      {about && (
        <dialog ref={dialog} aria-labelledby="story-title" className={styles.story}>
          <header>
            <h2 id="story-title">{about.title}</h2>
            <button className="uiAction uiActionNeutral" type="button" onClick={() => dialog.current?.close()}>
              <Icon name="back" />
              <span className="uiActionLabel">{about.close}</span>
            </button>
          </header>
          <article>
            {about.paragraphs.map((line) => <p key={line}>{line}</p>)}
            <footer>
              {about.sourceIntro}<a href="https://yupu.byebyebryan.com/santiaochuan.html#p240"
                rel="noreferrer" target="_blank">{about.source}</a>{about.sourceEnd}
            </footer>
          </article>
        </dialog>
      )}
    </main>
  );
}
