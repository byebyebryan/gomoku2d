import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useStore } from "zustand";

import { LanguagePicker, useMessages } from "../i18n/Language";
import { listing } from "../i18n/listing";
import { useDocumentTitle } from "../app/useDocumentTitle";
import { cloudAuthStore, type CloudAuthUser } from "../cloud/auth_store";
import {
  editPublishedReplay,
  loadCatalogPage,
  loadPublicProfile,
  type PublicCatalogEntry,
  type PublicCatalogPageSnapshot,
  type PublicProfileSnapshot,
} from "../cloud/sharing_public";
import { SharingConflictError } from "../cloud/sharing_common";
import { portableReplaySavedMatch } from "../replay/portable_replay_adapters";
import { decodePortableReplay, portableReplayFingerprint } from "../replay/portable_replay_codec";
import type { PrivateReplayMetadata } from "../replay/private_replay_metadata";
import type { SavedMatchV2 } from "../match/saved_match";
import { ReplayViewer } from "./ReplayRoute";
import styles from "./ReplayRoute.module.css";

interface PublishedReplayEditReturn {
  fingerprint: string;
  pageId: number;
  scrollTop: number;
}

interface LoadedPublication {
  uid: string;
  sessionUser: CloudAuthUser;
  profile: PublicProfileSnapshot;
  page: PublicCatalogPageSnapshot;
  entry: PublicCatalogEntry;
  match: SavedMatchV2;
  replay: ReturnType<typeof decodePortableReplay>["replay"];
  openingPly: number;
}

type ListingIssue = "invalidLink" | "incompleteLink" | "profileOff" | "gamesChanged"
  | "incompleteList" | "removed" | "mismatch" | "loadFailed";

type EditRouteState =
  | { uid: string; sessionUser: CloudAuthUser; status: "loading" }
  | { uid: string; sessionUser: CloudAuthUser; status: "error"; issue: ListingIssue }
  | ({ status: "ready" } & LoadedPublication);

function validPageId(search: string): number | null {
  const values = new URLSearchParams(search).getAll("page");
  return values.length === 1 && /^[0-3]$/.test(values[0] ?? "") ? Number(values[0]) : null;
}

function publishedReplayEditReturnFromState(
  value: unknown,
  fingerprint: string,
  pageId: number | null,
): PublishedReplayEditReturn | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const origin = (value as Record<string, unknown>).publishedReplayEditReturn;
  if (typeof origin !== "object" || origin === null || Array.isArray(origin)) return null;
  const record = origin as Record<string, unknown>;
  if (record.fingerprint !== fingerprint || !Number.isInteger(record.pageId)
    || record.pageId !== pageId || !Number.isInteger(record.scrollTop)
    || (record.scrollTop as number) < 0 || (record.scrollTop as number) > 1_000_000) return null;
  return {
    fingerprint,
    pageId: record.pageId as number,
    scrollTop: record.scrollTop as number,
  };
}

export function PublishedReplayEditRoute({ fingerprint }: { fingerprint: string }) {
  const t = useMessages(listing);
  const location = useLocation();
  const navigate = useNavigate();
  const auth = useStore(cloudAuthStore);
  const sessionUser = auth.status === "signed_in" ? auth.user : null;
  const uid = sessionUser?.uid ?? null;
  const pageId = validPageId(location.search);
  const returnState = publishedReplayEditReturnFromState(location.state, fingerprint, pageId)
    ?? (pageId === null ? null : { fingerprint, pageId, scrollTop: 0 });
  const [routeState, setRouteState] = useState<EditRouteState | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const requestRef = useRef(0);
  const latestUidRef = useRef<string | null>(uid);
  latestUidRef.current = uid;
  const initialSessionRef = useRef<CloudAuthUser | null>(null);
  const closingForSessionChangeRef = useRef(false);

  const returnToManager = () => navigate("/profile?tab=public", {
    replace: true,
    state: returnState ? { publishedReplayEditReturn: returnState } : undefined,
  });

  useEffect(() => {
    if (initialSessionRef.current !== null && initialSessionRef.current !== sessionUser) {
      closingForSessionChangeRef.current = true;
      initialSessionRef.current = sessionUser;
      requestRef.current += 1;
      returnToManager();
      return;
    }
    if (sessionUser) initialSessionRef.current = sessionUser;
  }, [sessionUser]);

  useEffect(() => {
    const request = ++requestRef.current;
    let cancelled = false;
    const isCurrent = () => !cancelled
      && latestUidRef.current === uid
      && cloudAuthStore.getState().status === "signed_in"
      && cloudAuthStore.getState().user?.uid === uid
      && cloudAuthStore.getState().user === sessionUser
      && requestRef.current === request;

    if (!uid) {
      setRouteState(null);
      return () => { cancelled = true; };
    }
    if (closingForSessionChangeRef.current) {
      setRouteState(null);
      return () => { cancelled = true; };
    }
    const fail = (issue: ListingIssue) => {
      if (isCurrent()) setRouteState({ uid, sessionUser: sessionUser!, status: "error", issue });
    };
    if (!/^[A-Za-z0-9_-]{43}$/.test(fingerprint)) {
      fail("invalidLink");
      return () => { cancelled = true; };
    }
    if (pageId === null) {
      fail("incompleteLink");
      return () => { cancelled = true; };
    }

    setRouteState({ uid, sessionUser: sessionUser!, status: "loading" });
    void (async () => {
      try {
        const [profile, page] = await Promise.all([
          loadPublicProfile(uid),
          loadCatalogPage(uid, pageId),
        ]);
        if (!isCurrent()) return;
        if (!profile?.enabled || profile.uid !== uid) {
          return fail("profileOff");
        }
        if (!page || page.uid !== uid || page.pageId !== pageId || page.generation !== profile.generation) {
          return fail("gamesChanged");
        }
        if (profile.catalogPageCounts !== null && page.entries.length !== profile.catalogPageCounts[pageId]) {
          return fail("incompleteList");
        }
        const entry = page.entries.find((candidate) => candidate.fingerprint === fingerprint);
        if (!entry) {
          return fail("removed");
        }
        const validated = decodePortableReplay(entry.payload);
        const actualFingerprint = await portableReplayFingerprint(validated);
        if (!isCurrent()) return;
        if (actualFingerprint !== fingerprint) {
          return fail("mismatch");
        }
        const openingPly = validated.replay.viewPly ?? validated.replay.moves.length;
        const match = portableReplaySavedMatch(validated, fingerprint, new Date().toISOString());
        setRouteState({
          uid,
          sessionUser: sessionUser!,
          status: "ready",
          profile,
          page,
          entry,
          match,
          replay: validated.replay,
          openingPly,
        });
      } catch {
        fail("loadFailed");
      }
    })();

    return () => { cancelled = true; };
  }, [auth.user, fingerprint, pageId, reloadKey, sessionUser, uid]);

  const visible = routeState?.uid === uid && routeState.sessionUser === sessionUser ? routeState : null;
  useDocumentTitle(visible?.status === "ready" ? t.analysis : t.edit);
  if (!uid) return <main className={styles.page}><section className={`${styles.notFound} uiPanel`}>
    <LanguagePicker />
    <h1>{auth.status === "loading" ? t.checking : t.signInToEdit}</h1>
    <p>{auth.status === "loading" ? t.loadingAccount : t.instructions}</p>
    <Link className="uiAction uiActionSecondary" to="/profile?tab=public">{t.publicProfile}</Link>
  </section></main>;

  if (visible?.status === "ready") {
    const publication = visible;
    const details: NonNullable<ComponentProps<typeof ReplayViewer>["details"]> = {
      kind: "public",
      value: { title: publication.entry.title, note: "", opening_ply: publication.openingPly },
      returnLabel: t.publishedGames,
      onCancel: returnToManager,
      onSave: async (draft: PrivateReplayMetadata) => {
        const current = cloudAuthStore.getState();
        if (current.status !== "signed_in" || current.user?.uid !== publication.uid
          || current.user !== publication.sessionUser) {
          throw new SharingConflictError("The signed-in account changed. Reopen this listing with the account that published it.");
        }
        if (draft.note) throw new Error("Private notes can’t be added to a public listing.");
        const effectiveOpening = draft.opening_ply ?? publication.replay.moves.length;
        const unchanged = draft.title === publication.entry.title && effectiveOpening === publication.openingPly;
        if (unchanged) {
          returnToManager();
          return;
        }
        await editPublishedReplay(
          publication.uid,
          publication.page.pageId,
          fingerprint,
          { title: draft.title, opening_ply: draft.opening_ply },
          publication.profile.revision,
          publication.profile.generation,
          publication.page.revision,
          {},
          () => {
            const latest = cloudAuthStore.getState();
            return latest.status === "signed_in" && latest.user?.uid === publication.uid
              && latest.user === publication.sessionUser;
          },
        );
        const afterSave = cloudAuthStore.getState();
        if (afterSave.status !== "signed_in" || afterSave.user?.uid !== publication.uid
          || afterSave.user !== publication.sessionUser) {
          throw new SharingConflictError("The signed-in account changed. Check the listing before saving again.");
        }
        returnToManager();
      },
    };
    return <ReplayViewer key={`${publication.uid}:${fingerprint}:${publication.page.revision}`}
      match={publication.match}
      localDisplayName=""
      preserveNames
      initialMoveIndex={publication.openingPly}
      source={publication.replay}
      fingerprint={fingerprint}
      publishEligible={false}
      contextLabel={t.published}
      details={details} />;
  }

  const error = visible?.status === "error" ? t[visible.issue] : null;
  return <main className={styles.page}><section className={`${styles.notFound} uiPanel`}>
    <LanguagePicker />
    <h1>{error ? t.unavailableListing : t.loading}</h1>
    <p>{error ?? t.checkingGames}</p>
    <div>
      {error && <button className="uiAction uiActionPrimary" type="button" onClick={() => setReloadKey((key) => key + 1)}>{t.again}</button>}
      <button className="uiAction uiActionSecondary" type="button" onClick={returnToManager}>{t.publicProfile}</button>
    </div>
  </section></main>;
}
