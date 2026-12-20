import { Link } from "react-router-dom";

import { LanguagePicker, useMessages } from "../i18n/Language";
import { home } from "../i18n/home";
import { shell } from "../i18n/shell";
import { PROJECT_SOURCE_URL } from "../app/links";
import { useDocumentTitle } from "../app/useDocumentTitle";
import { APP_VERSION } from "../app/version";
import { Icon } from "../ui/Icon";
import styles from "./HomeRoute.module.css";

export function HomeRoute() {
  const t = useMessages(home);
  const { gameTitle } = useMessages(shell);
  useDocumentTitle(undefined, t.summary);

  return (
    <main className={styles.page}>
      <section className={styles.hero}>
        <p className="uiPageEyebrow">{t.author}</p>
        <h1 className={styles.title}>{gameTitle}</h1>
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
              <span aria-hidden="true">/</span>
              <Link to="/dev/">{t.dev}</Link>
            </span>
            <span className={styles.footerLinkGroup}>
              <a href={PROJECT_SOURCE_URL} rel="noreferrer" target="_blank">
                {t.source}
              </a>
              <span aria-hidden="true">/</span>
              <Link to="/privacy/">{t.privacy}</Link>
              <span aria-hidden="true">/</span>
              <Link to="/terms/">{t.terms}</Link>
            </span>
          </nav>
        </div>
      </section>
    </main>
  );
}
