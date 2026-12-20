import { CloudSnapshotConflict } from "./cloud_snapshot_write";
import { createStore, type StoreApi } from "zustand/vanilla";

import {
  promoteLocalProfileToCloud,
  promotionInputKey,
  type LocalProfilePromotionInput,
  type LocalProfilePromotionResult,
} from "./cloud_promotion";

export type CloudPromotionStatus = "idle" | "promoting" | "complete" | "error";

export interface CloudPromotionState {
  snapshotConflict?: boolean;
  errorMessage: string | null;
  promote: (input: LocalProfilePromotionInput) => Promise<LocalProfilePromotionResult | null>;
  reset: () => void;
  result: LocalProfilePromotionResult | null;
  status: CloudPromotionStatus;
}

export interface CloudPromotionStoreOptions {
  promoteLocalProfile?: (input: LocalProfilePromotionInput) => Promise<LocalProfilePromotionResult>;
}

function errorMessageFor(error: unknown): string {
  return error instanceof Error ? error.message : "Cloud promotion failed.";
}

export function createCloudPromotionStore(
  options: CloudPromotionStoreOptions = {},
): StoreApi<CloudPromotionState> {
  const promoteLocalProfile = options.promoteLocalProfile ?? promoteLocalProfileToCloud;
  let requestId = 0;
  let completedInputKey: string | null = null;
  let activeInputKey: string | null = null;
  let activePromise: Promise<LocalProfilePromotionResult | null> | null = null;

  return createStore<CloudPromotionState>((set, get) => ({
    errorMessage: null,
    promote: async (input) => {
      const inputKey = promotionInputKey(input);
      if (completedInputKey === inputKey) {
        return get().result;
      }
      if (activeInputKey === inputKey && activePromise) {
        return activePromise;
      }

      const currentRequestId = requestId + 1;
      requestId = currentRequestId;
      activeInputKey = inputKey;

      set({
        errorMessage: null,
        result: null,
        status: "promoting",
      });

      const promotionPromise = (async () => {
        try {
          const result = await promoteLocalProfile(input);
          if (requestId !== currentRequestId) {
            return null;
          }

          completedInputKey = inputKey;
          set({
            errorMessage: null,
            result,
            status: "complete",
          });
          return result;
        } catch (error) {
          if (requestId !== currentRequestId) {
            return null;
          }

          set({
            errorMessage: errorMessageFor(error),
            snapshotConflict: error instanceof CloudSnapshotConflict,
            result: null,
            status: "error",
          });
          return null;
        } finally {
          if (activeInputKey === inputKey && requestId === currentRequestId) {
            activeInputKey = null;
            activePromise = null;
          }
        }
      })();

      activePromise = promotionPromise;
      return promotionPromise;
    },
    reset: () => {
      requestId += 1;
      activeInputKey = null;
      activePromise = null;
      completedInputKey = null;
      set({
        errorMessage: null,
        result: null,
        status: "idle",
      });
    },
    result: null,
    status: "idle",
  }));
}

export const cloudPromotionStore = createCloudPromotionStore();
