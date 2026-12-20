import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";

import { LanguagePicker, useMessages } from "../i18n/Language";
import { replay } from "../i18n/replay";
import { portableReplayToSavedMatch, type PortableReplaySavedMatchProjection } from "../replay/portable_replay_adapters";
import { decodePortableReplayFragment } from "../replay/portable_replay_codec";
import { useDocumentTitle } from "../app/useDocumentTitle";
import { ReplayViewer } from "./ReplayRoute";
import styles from "./ReplayRoute.module.css";
import { publicProfilePath, publicReplayReturnWithLocationState } from "./public_player_navigation";

export function SharedReplayRoute() {
  const t = useMessages(replay);

  const location = useLocation();
  const { hash, search, state } = location;
  const publicReplayReturn = publicReplayReturnWithLocationState(search, state);
  const [loaded, setLoaded] = useState<{ hash: string; value: PortableReplaySavedMatchProjection } | null>(null);
  const [failure, setFailure] = useState<{ hash: string; message: "missingGame" | "newFormat" | "badLink" } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const decoded = decodePortableReplayFragment(hash);
        const value = await portableReplayToSavedMatch(decoded.replay);
        if (!cancelled) setLoaded({ hash, value });
      } catch {
        const message = !hash || hash === "#g2r1="
          ? "missingGame"
          : /^#g2r(?!1=)\d+=/.test(hash) ? "newFormat" : "badLink";
        if (!cancelled) setFailure({ hash, message });
      }
    })();
    return () => { cancelled = true; };
  }, [hash]);
  useDocumentTitle(failure?.hash === hash ? t.unavailable : loaded?.hash === hash ? t.analysis : t.sharedTitle);
  if (loaded?.hash === hash) return <ReplayViewer key={hash} match={loaded.value.match}
    localDisplayName="" preserveNames source={loaded.value.replay}
    fingerprint={loaded.value.fingerprint}
    initialMoveIndex={loaded.value.replay.viewPly ?? loaded.value.match.move_count}
    publicReplayReturn={publicReplayReturn ?? undefined} />;
  const returnLink = publicReplayReturn ? (
    <Link
      className="uiAction uiActionSecondary"
      state={{ publicReplayReturn }}
      to={publicProfilePath(publicReplayReturn.uid, publicReplayReturn.page - 1)}
    >
      {t.backToPublic}
    </Link>
  ) : null;
  return <main className={styles.page}><section className={`${styles.notFound} uiPanel`}>
    <h1>{failure?.hash === hash ? t.unavailable : t.loadingShared}</h1>
    <p>{failure?.hash === hash ? t[failure.message] : t.checkRules}</p>
    <LanguagePicker />
    {returnLink}
    <Link className="uiAction uiActionSecondary" to="/">{t.home}</Link>
  </section></main>;
}
