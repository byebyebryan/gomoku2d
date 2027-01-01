import { Link } from "react-router-dom";

import { useLocale, useMessages } from "../i18n/Language";
import { common } from "../i18n/common";
import { PROJECT_SOURCE_URL } from "../app/links";
import { useDocumentTitle } from "../app/useDocumentTitle";
import styles from "./PolicyRoute.module.css";

type PolicyPageKind = "privacy" | "terms";

interface PolicyRouteProps {
  kind: PolicyPageKind;
}

const UPDATED: Record<PolicyPageKind, string> = {
  privacy: "January 1, 2027",
  terms: "December 18, 2026",
};

export function PolicyRoute({ kind }: PolicyRouteProps) {
  const locale = useLocale();
  const t = useMessages(common);
  const isPrivacy = kind === "privacy";
  const title = isPrivacy ? "Privacy" : "Terms";

  useDocumentTitle(isPrivacy ? "Privacy Policy" : "Terms of Service");

  return (
    <main className={styles.page} lang="en">
      <div className={styles.shell}>
        <header className={styles.hero}>
          <div className={styles.headerRow}>
            <div>
              <p className="uiPageEyebrow">Gomoku2D policy</p>
              <h1 className={styles.title}>{title}</h1>
              <p className={styles.updated}>Last updated {UPDATED[kind]}</p>
            </div>
            <nav className={styles.links} aria-label={`${title} links`}>
              <Link className="uiAction uiActionNeutral" to="/">
                <span className="uiActionLabel" lang={locale}>{t.home}</span>
              </Link>
              <a
                className="uiAction uiActionNeutral"
                href={PROJECT_SOURCE_URL}
                rel="noreferrer"
                target="_blank"
              >
                <span className="uiActionLabel">Source</span>
              </a>
              <Link
                className="uiAction uiActionNeutral"
                to={isPrivacy ? "/terms/" : "/privacy/"}
              >
                <span className="uiActionLabel">{isPrivacy ? "Terms" : "Privacy"}</span>
              </Link>
            </nav>
          </div>
        </header>

        <article className={styles.panel}>
          {isPrivacy ? <PrivacyContent /> : <TermsContent />}
        </article>
      </div>
    </main>
  );
}

function PrivacyContent() {
  return (
    <>
      <p className={styles.summary}>
        Gomoku2D is a local-first browser game. Most play data stays in your
        browser. Google sign-in is optional; when you use it, Gomoku2D stores a
        cloud profile and private game history so your profile and games can sync
        across browsers.
      </p>

      <div className={styles.sections}>
        <section className={styles.section}>
          <h2>Information stored locally</h2>
          <p>
            Gomoku2D stores your local profile, game and bot settings, board-hint
            and touch preferences, game history, saved replay copies, and cached replay analyses in
            your browser’s local storage. When you sign in, this browser also keeps
            a copy of your account history and queues pending updates. See Data deletion
            below for what each Profile action clears.
          </p>
          <p>
            If you choose an interface language, it stays in this browser and
            does not sync to your account. Signing out, resetting a profile or
            deleting cloud data leaves this preference in place. Choose Use
            browser language in Settings to remove it.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Information stored for cloud profiles and history</h2>
          <p>
            If you sign in with Google, Gomoku2D may store a private cloud profile
            in Firebase/Firestore. That profile can include your Google account
            identifier, profile name, avatar URL, provider IDs, saved game and bot
            settings, board-hint and touch preferences, and login/update
            timestamps. The app-owned profile does not copy your email address
            into Firestore. Gomoku2D may also store private game history,
            including game results, rule variants, players, moves, timestamps, and
            replay metadata. Replay-analysis results are cached locally and are
            not synced to your cloud profile. Games you finish from an existing position
            use the same private game history and sync. Replays you save for study go in a
            separate private library. Guest replays stay in this browser until you clear them.
            You can copy them to your account after signing in.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Sharing replays and public profiles</h2>
          <p>A replay link contains the game moves, player names, optional public profile identifiers, bot settings and any starting-position origin metadata. Anyone with the link can view or copy it without signing in. Sharing a link does not automatically publish it or save it to someone’s private history.</p>
          <p>
            Your public profile stays off until you confirm a public name. Anyone with the
            profile link can see that name, your account identifier and the games you publish.
            Your name in a published replay can differ from your public name and links to
            your public profile. The publisher supplies the player names and attribution.
            Gomoku2D does not independently verify them.
          </p>
          <p>
            When you open a public profile, Cloudflare uses the player ID in the
            link to read the public profile and game listings from Firestore.
            Those requests omit sign-in credentials and use no shared cache.
            On our backup site, your browser reads the records directly from
            Firestore. An open tab can keep showing what it already loaded.
          </p>
          <p>
            If you turn on public statistics, your profile also shows totals from My games,
            including games you haven’t published. These include games, wins, losses, draws,
            win rate and the date you shared or updated the summary. New games do not update
            the summary automatically. Public profiles do not expose your private settings,
            provider metadata or full game history.
          </p>
          <p>
            Unpublishing removes a listing. Turning statistics off removes the summary.
            Disabling your public profile hides it and removes its listings and statistics.
            If you enable it again, it starts empty with statistics off. You can’t recall
            replay links or copies that others already have.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Google sign-in</h2>
          <p>
            Google handles authentication. Gomoku2D does not receive or store your
            Google password. Google may process sign-in data according to
            Google&apos;s own privacy policy and account settings.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Analytics and advertising</h2>
          <p>
            Gomoku2D counts opens of the home page, guide, rules and developer
            overview. A new game counts once, on your first legal move in a
            fresh round. Continuing a replay does not count as a new game.
          </p>
          <p>
            The counter sends a fixed code without cookies, an account ID,
            a referring page, a game link or any moves. Cloudflare processes
            the connection, including your network address. The counter passes
            only a preset event and page to a self-hosted Plausible service.
            It skips embedded pages and honors Global Privacy Control and
            Do Not Track. Gomoku2D uses no advertising trackers and does not
            sell your data.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Experimental cloud features</h2>
          <p className={styles.callout}>
            Cloud profiles and history are experimental. Cloud data may be changed,
            migrated, or reset while backend work continues.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Data deletion</h2>
          <p>
            When signed out, choose Reset profile to clear local settings, game history,
            guest replays and cached analysis in this browser.
          </p>
          <p>
            When signed in, choose Reset private data to reset your private profile,
            game history and saved replays here and in your account. This also clears
            cached analysis here. Guest replays, your public profile, statistics and
            listings stay as they are.
          </p>
          <p>
            To delete your cloud data, open Reset private data and choose Delete cloud data.
            This removes your Gomoku2D cloud profile, game history, private replay library,
            public name, statistics and listings. It signs you out and clears this browser’s
            downloaded account history and pending history updates. Your Google account is
            unaffected.
          </p>
          <p>
            Games saved locally and replay copies stay in this browser. Review saved account
            copies before uploading them again. Empty public and private records remain,
            without names or games, to block outdated writes. Copied replay links still work.
            Clear this site’s browser data to remove all local copies.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Contact</h2>
          <p>
            For privacy questions or deletion requests, email{" "}
            <a href="mailto:gomoku2d@byebyebryan.com">gomoku2d@byebyebryan.com</a>.
          </p>
        </section>
      </div>
    </>
  );
}

function TermsContent() {
  return (
    <>
      <p className={styles.summary}>
        Gomoku2D is a browser Gomoku/Renju game. You can play locally without an
        account, or sign in for cloud profile and private history features.
      </p>

      <div className={styles.sections}>
        <section className={styles.section}>
          <h2>Use of the game</h2>
          <p>
            Use Gomoku2D for normal play, testing, and feedback. Do not use the
            hosted app to abuse, disrupt, overload, attack, or interfere with the
            service or other users.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Cloud profile and history status</h2>
          <p className={styles.callout}>
            Cloud profiles and private history are experimental. Cloud data may be
            changed, migrated, or reset while backend work continues.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Your content</h2>
          <p>
            If you set a profile name or publish a replay, keep the content lawful and appropriate and share only information you intend to make public. Participant names are unverified snapshots. Gomoku2D may
            remove or reset cloud-backed content that is abusive, unlawful, or
            harmful to the service.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Profile reset and deletion</h2>
          <p>
            Profile offers Reset profile when signed out and Reset private data when signed in.
            To remove your Gomoku2D cloud profile, game history, private replay library,
            public name, statistics and listings, open Reset private data and choose Delete
            cloud data. This signs you out and clears this browser’s downloaded account
            history and pending history updates.
          </p>
          <p>
            Games saved locally and replay copies stay in this browser. Review saved account
            copies before uploading them again. Empty records remain to block outdated writes.
            Copied replay links still work. See the <Link to="/privacy/">Privacy Policy</Link> for
            details, including how to clear local data.
          </p>
        </section>

        <section className={styles.section}>
          <h2>No warranty</h2>
          <p>
            Gomoku2D is provided as-is. The app may contain bugs, downtime,
            incomplete features, or data loss, especially while cloud features are
            still experimental.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Open source license</h2>
          <p>
            The source code is available under the license in the repository. These
            terms apply to use of the hosted app and do not replace the repository
            license for source code usage.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Changes</h2>
          <p>
            These terms may change as Gomoku2D evolves. Continued use of the hosted
            app after changes means you accept the updated terms.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Contact</h2>
          <p>
            For questions about these terms, email{" "}
            <a href="mailto:gomoku2d@byebyebryan.com">gomoku2d@byebyebryan.com</a>.
          </p>
        </section>
      </div>
    </>
  );
}
