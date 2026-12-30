import type { Firestore } from "firebase/firestore";

import { savedMatchIsAfterReset, type SavedMatchV2 } from "../match/saved_match";
import type { ProfileSettings } from "../profile/profile_settings";

import type { CloudAuthUser } from "./auth_store";
import {
  CLOUD_REPLAY_MATCHES_LIMIT,
  cloudProfileFromDocument,
  cloudProfileSnapshotUpdate,
  cloudSettingsFromProfileSettings,
  projectCloudMatchHistory,
  type CloudProfile,
  type CloudProfileDocument,
} from "./cloud_profile";
import { writeCloudSnapshot } from "./cloud_snapshot_write";

export const CLOUD_HISTORY_LIMIT = CLOUD_REPLAY_MATCHES_LIMIT;

export interface CloudHistoryBackend {
  loadProfile: () => Promise<CloudProfileDocument | null>;
  updateProfile: (patch: Record<string, unknown>) => Promise<void>;
}

export interface CloudHistoryOptions {
  backend?: CloudHistoryBackend;
  firestore?: Firestore;
}

export interface CloudSaveHistoryResult {
  matches: SavedMatchV2[];
  profile: CloudProfile;
}

async function resolveCloudHistoryBackend(user: CloudAuthUser, options: CloudHistoryOptions, expected?: CloudProfile): Promise<CloudHistoryBackend> {
  if (options.backend) {
    return options.backend;
  }

  const { doc, getDoc, getFirebaseClients } = await import("./firebase");
  const firestore = options.firestore ?? getFirebaseClients()?.firestore;
  if (!firestore) {
    throw new Error("Cloud history is not configured for this build.");
  }

  const profileRef = doc(firestore, "profiles", user.uid);

  return {
    loadProfile: async () => {
      const snapshot = await getDoc(profileRef);
      return snapshot.exists() ? (snapshot.data() as CloudProfileDocument) : null;
    },
    updateProfile: async (patch) => {
      await writeCloudSnapshot(firestore, user, expected, patch);
    },
  };
}

export function cloudHistoryFromProfile(
  profile: Pick<CloudProfile, "matchHistory" | "resetAt">,
  historyResetAt: string | null | undefined = profile.resetAt,
): SavedMatchV2[] {
  return profile.matchHistory.replayMatches.filter((match) => savedMatchIsAfterReset(match, historyResetAt));
}

export async function loadCloudHistory(
  user: CloudAuthUser,
  options: CloudHistoryOptions & { historyResetAt?: string | null } = {},
): Promise<SavedMatchV2[]> {
  const backend = await resolveCloudHistoryBackend(user, options);
  const document = await backend.loadProfile();
  const profile = cloudProfileFromDocument(user, undefined, document);
  return cloudHistoryFromProfile(profile, options.historyResetAt);
}

export async function saveCloudHistorySnapshot(
  user: CloudAuthUser,
  input: {
    cloudProfile: CloudProfile;
    displayName: string;
    matches: SavedMatchV2[];
    settings: ProfileSettings;
  },
  options: CloudHistoryOptions = {},
): Promise<CloudSaveHistoryResult> {
  const backend = await resolveCloudHistoryBackend(user, options, input.cloudProfile);
  const { matchHistory } = projectCloudMatchHistory({
    existing: input.cloudProfile.matchHistory,
    matches: input.matches,
    replaceReplays: true,
    resetAt: input.cloudProfile.resetAt,
    user,
  });
  const patch = cloudProfileSnapshotUpdate({
    displayName: input.displayName,
    matchHistory,
    settings: input.settings,
    user,
  });

  await backend.updateProfile(patch);
  const syncedAt = new Date().toISOString();

  return {
    matches: matchHistory.replayMatches,
    profile: {
      ...input.cloudProfile,
      displayName: input.displayName,
      matchHistory,
      settings: cloudSettingsFromProfileSettings(input.settings),
      updatedAt: syncedAt,
    },
  };
}
