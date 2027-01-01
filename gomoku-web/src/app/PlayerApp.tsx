import { Suspense, lazy } from "react";
import { matchRoutes, Navigate, Route, Routes, useLocation } from "react-router-dom";

import { LanguageNotice } from "../i18n/Language";
import { PageLoading } from "./PageLoading";
import { PublicPlayerRoute, publicPlayerPath } from "./public_player_entry";
import { CloudAuthController, CloudSessionController } from "../cloud/CloudSessionController";
import { HomeRoute } from "../routes/HomeRoute";
import { LocalPersistenceNotice } from "../profile/LocalPersistenceNotice";
import styles from "./App.module.css";

const standaloneRoutes = [{ path: "/replay/shared" }, { path: publicPlayerPath }];

const LocalMatchRoute = lazy(async () => ({
  default: (await import("../routes/LocalMatchRoute")).LocalMatchRoute,
}));
const ProfileRoute = lazy(async () => ({
  default: (await import("../routes/ProfileRoute")).ProfileRoute,
}));
const ReplayRoute = lazy(async () => ({
  default: (await import("../routes/ReplayRoute")).ReplayRoute,
}));
const SharedReplayRoute = lazy(async () => ({
  default: (await import("../routes/SharedReplayRoute")).SharedReplayRoute,
}));
const SettingsRoute = lazy(async () => ({
  default: (await import("../routes/SettingsRoute")).SettingsRoute,
}));
const RulesRoute = lazy(async () => ({
  default: (await import("../routes/RulesRoute")).RulesRoute,
}));
const GuideRoute = lazy(async () => ({
  default: (await import("../routes/GuideRoute")).GuideRoute,
}));
const PolicyRoute = lazy(async () => ({
  default: (await import("../routes/PolicyRoute")).PolicyRoute,
}));

export function PlayerApp() {
  const { pathname } = useLocation();
  const standalone = matchRoutes(standaloneRoutes, { pathname }) !== null;
  return (
    <div className={styles.app}>
      <CloudAuthController />
      {!standalone && <CloudSessionController />}
      <LanguageNotice />
      <LocalPersistenceNotice />
      <div className={styles.content}>
        <Routes>
          <Route path="/" element={<HomeRoute />} />
          <Route
            path="/match/local"
            element={
              <Suspense fallback={<PageLoading message="loadingMatch" />}>
                <LocalMatchRoute />
              </Suspense>
            }
          />
          <Route
            path="/settings"
            element={
              <Suspense fallback={<PageLoading message="loadingSettings" />}>
                <SettingsRoute />
              </Suspense>
            }
          />
          <Route
            path="/profile"
            element={
              <Suspense fallback={<PageLoading message="loadingProfile" />}>
                <ProfileRoute />
              </Suspense>
            }
          />
          <Route
            path={publicPlayerPath}
            element={
              <Suspense fallback={<PageLoading message="loadingPublic" />}>
                <PublicPlayerRoute />
              </Suspense>
            }
          />
          <Route
            path="/replay/shared"
            element={
              // Remount the boundary so the profile link is no longer
              // clickable while the shared board downloads.
              <Suspense key="shared-replay" fallback={<PageLoading message="loadingShared" />}>
                <SharedReplayRoute />
              </Suspense>
            }
          />
          <Route
            path="/replay/:matchId"
            element={
              <Suspense fallback={<PageLoading message="loadingReplay" />}>
                <ReplayRoute />
              </Suspense>
            }
          />
          <Route
            path="/rules/*"
            element={
              <Suspense fallback={<PageLoading message="loadingPage" />}>
                <RulesRoute />
              </Suspense>
            }
          />
          <Route
            path="/guide/*"
            element={
              <Suspense fallback={<PageLoading message="loadingPage" />}>
                <GuideRoute />
              </Suspense>
            }
          />
          <Route
            path="/privacy/*"
            element={
              <Suspense fallback={<PageLoading message="loadingPage" />}>
                <PolicyRoute kind="privacy" />
              </Suspense>
            }
          />
          <Route
            path="/terms/*"
            element={
              <Suspense fallback={<PageLoading message="loadingPage" />}>
                <PolicyRoute kind="terms" />
              </Suspense>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </div>
  );
}
