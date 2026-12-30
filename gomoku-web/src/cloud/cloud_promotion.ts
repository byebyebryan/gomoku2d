import type { Firestore } from "firebase/firestore";

import {
  DEFAULT_LOCAL_DISPLAY_NAME,
  type LocalProfileMatchHistory,
  type LocalProfileIdentity,
  type LocalProfileSettings,
} from "../profile/local_profile_store";
import { profileSettingsEqual } from "../profile/profile_settings";

import type { CloudAuthUser } from "./auth_store";
import {
  cloudProfileNeedsSnapshotSync,
  cloudProfileSnapshotUpdate,
  cloudSettingsDocument,
  cloudSettingsFromProfileSettings,
  existingCloudProfileUpdate,
  emptyCloudMatchHistory,
  projectCloudMatchHistory,
  type CloudMatchHistory,
  type CloudProfileSettings,
  type CloudProfile,
} from "./cloud_profile";
import { writeCloudSnapshot } from "./cloud_snapshot_write";

export interface LocalProfilePromotionInput {
  sourceProfile?: CloudProfile;
  /** Current display name on the cloud profile; undefined means not yet loaded. */
  cloudDisplayName?: string | null;
  cloudMatchHistory?: CloudMatchHistory | null;
  /** Current cloud settings; undefined means not yet loaded. */
  cloudSettings?: CloudProfileSettings | null;
  localMatchHistory: LocalProfileMatchHistory;
  localProfile: LocalProfileIdentity;
  resetAt?: string | null;
  settings: LocalProfileSettings;
  user: CloudAuthUser;
}

export interface LocalProfilePromotionResult {
  localMatchesSynced: number;
  profileDisplayNamePromoted: boolean;
  promotedDisplayName: string | null;
}

export interface CloudPromotionBackend {
  updateProfile: (patch: Record<string, unknown>) => Promise<void>;
}

export interface PromoteLocalProfileToCloudOptions {
  backend?: CloudPromotionBackend;
  firestore?: Firestore;
}

function customLocalDisplayName(profile: LocalProfileIdentity): string | null {
  const name = profile.displayName.trim();
  return name && name !== DEFAULT_LOCAL_DISPLAY_NAME ? name : null;
}

function cloudDisplayNameIsProviderDefault(cloudName: string | null | undefined, providerName: string): boolean {
  return cloudName === null || cloudName === providerName;
}

export function cloudProfilePromotionUpdate(input: LocalProfilePromotionInput): Record<string, unknown> | null {
  const baseUpdate = input.cloudSettings ? null : existingCloudProfileUpdate(input.user);
  const update: Record<string, unknown> = baseUpdate ? { ...baseUpdate } : {};
  const customLocal = customLocalDisplayName(input.localProfile);
  const nextSettings = cloudSettingsFromProfileSettings(input.settings);

  if (!input.cloudSettings || !profileSettingsEqual(input.cloudSettings, nextSettings)) {
    update.settings = cloudSettingsDocument(nextSettings);
  }

  // Only promote the local custom name if the cloud name hasn't been customized
  // by another device (i.e., still holds the provider default or hasn't been set).
  if (customLocal && cloudDisplayNameIsProviderDefault(input.cloudDisplayName, input.user.displayName)) {
    update.display_name = customLocal;
  }

  return Object.keys(update).length > 0 ? update : null;
}

function createFirestorePromotionBackend(user: CloudAuthUser, firestore: Firestore, source?: CloudProfile): CloudPromotionBackend {
  return {
    updateProfile: async (patch) => {
      await writeCloudSnapshot(firestore, user, source, patch);
    },
  };
}

async function resolvePromotionBackend(
  user: CloudAuthUser,
  options: PromoteLocalProfileToCloudOptions,
  source?: CloudProfile,
): Promise<CloudPromotionBackend> {
  if (options.backend) {
    return options.backend;
  }

  const { getFirebaseClients } = await import("./firebase");
  const firestore = options.firestore ?? getFirebaseClients()?.firestore;
  if (!firestore) {
    throw new Error("Cloud promotion is not configured for this build.");
  }

  return createFirestorePromotionBackend(user, firestore, source);
}

export function promotionInputKey(input: LocalProfilePromotionInput): string {
  return JSON.stringify({
    cloud: [
      input.cloudDisplayName !== undefined,
      input.cloudDisplayName ?? null,
      input.cloudSettings !== undefined,
      input.cloudSettings ?? null,
    ],
    history: input.localMatchHistory,
    cloudHistory: input.cloudMatchHistory ?? null,
    reset: input.resetAt ?? null,
    profile: [input.localProfile.id, input.localProfile.displayName],
    settings: input.settings,
    uid: input.user.uid,
  });
}

/** One history projection for sync preflight, writes and the local cache patch. */
export function planPromotedMatchHistory(input: Pick<LocalProfilePromotionInput,
  "cloudMatchHistory" | "localMatchHistory" | "resetAt" | "sourceProfile" | "user"
>): { matchHistory: CloudMatchHistory; localMatchesSynced: number } {
  const existing = input.sourceProfile?.matchHistory ?? input.cloudMatchHistory;
  const resetAt = input.sourceProfile ? input.sourceProfile.resetAt : input.resetAt;
  const localArchive = input.localMatchHistory.archivedStats;
  const initialArchive = localArchive.archived_count > 0 && !localArchive.archived_before && input.sourceProfile?.updatedAt
    ? { ...localArchive, archived_before: input.sourceProfile.updatedAt }
    : localArchive;
  const { matchHistory, importedReplayCount } = projectCloudMatchHistory({
    existing: existing ?? emptyCloudMatchHistory(),
    initialArchive: existing ? initialArchive : undefined,
    matches: input.localMatchHistory.replayMatches,
    resetAt,
    summaries: input.localMatchHistory.summaryMatches.map((summary) => ({
      ...summary,
      trust: "client_uploaded",
    })),
    user: input.user,
  });
  return { matchHistory, localMatchesSynced: importedReplayCount };
}

export async function promoteLocalProfileToCloud(
  input: LocalProfilePromotionInput,
  options: PromoteLocalProfileToCloudOptions = {},
): Promise<LocalProfilePromotionResult> {
  const backend = await resolvePromotionBackend(input.user, options, input.sourceProfile);
  const { matchHistory, localMatchesSynced } = planPromotedMatchHistory(input);
  const cloudMatchHistory = input.sourceProfile?.matchHistory ?? input.cloudMatchHistory ?? emptyCloudMatchHistory();
  const profileUpdate = cloudProfilePromotionUpdate(input);
  const displayName = typeof profileUpdate?.display_name === "string"
    ? profileUpdate.display_name
    : input.cloudDisplayName ?? input.user.displayName;
  const nextSettings = cloudSettingsFromProfileSettings(input.settings);
  const needsSnapshotSync = cloudProfileNeedsSnapshotSync({
    cloudDisplayName: input.cloudDisplayName ?? input.user.displayName,
    cloudMatchHistory,
    cloudSettings: input.cloudSettings ?? nextSettings,
    displayName,
    matchHistory,
    settings: input.settings,
  });

  if (needsSnapshotSync || profileUpdate) {
    const snapshotUpdate = cloudProfileSnapshotUpdate({
      displayName,
      matchHistory,
      settings: input.settings,
      user: input.user,
    });

    await backend.updateProfile(profileUpdate ? { ...profileUpdate, ...snapshotUpdate } : snapshotUpdate);
  }

  return {
    localMatchesSynced,
    profileDisplayNamePromoted: Boolean(
      profileUpdate && Object.prototype.hasOwnProperty.call(profileUpdate, "display_name"),
    ),
    promotedDisplayName: profileUpdate && typeof profileUpdate.display_name === "string"
      ? profileUpdate.display_name
      : null,
  };
}
