import { createStore, type StoreApi } from "zustand/vanilla";
import type { Unsubscribe } from "firebase/auth";

import { firebaseEmulatorsFromEnv, isFirebaseConfigured } from "./firebase_config";

export interface CloudAuthUserProvider {
  avatarUrl: string | null;
  displayName: string | null;
  provider: string;
}

export interface CloudAuthUser {
  avatarUrl: string | null;
  displayName: string;
  email: string | null;
  providers?: CloudAuthUserProvider[];
  providerIds: string[];
  uid: string;
}

export type CloudAuthStatus = "unconfigured" | "loading" | "signed_out" | "signed_in" | "error";

export interface CloudAuthBackend {
  completeRedirectSignIn?: () => Promise<void>;
  onAuthStateChanged: (
    onUser: (user: CloudAuthUser | null) => void,
    onError: (error: Error) => void,
  ) => Unsubscribe;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

export interface CloudAuthState {
  errorMessage: string | null;
  isConfigured: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  start: () => void;
  status: CloudAuthStatus;
  stop: () => void;
  user: CloudAuthUser | null;
}

export interface CloudAuthStoreOptions {
  backend?: CloudAuthBackend | null;
  createBackend?: () => CloudAuthBackend | null | Promise<CloudAuthBackend | null>;
}

function errorMessageFor(error: unknown): string {
  return error instanceof Error ? error.message : "Cloud sign-in failed.";
}

export function createCloudAuthStore(
  options: CloudAuthStoreOptions = {},
): StoreApi<CloudAuthState> {
  let backend = options.backend ?? null;
  let unsubscribe: Unsubscribe | null = null;

  let starting = false;
  let generation = 0;

  const store = createStore<CloudAuthState>((set, get) => {
    function failedToStart(id: number, error: unknown) {
      if (id !== generation) return;
      starting = false;
      set({ errorMessage: errorMessageFor(error), isConfigured: false, status: "error", user: null });
    }

    function subscribe(id: number, active: CloudAuthBackend | null) {
      if (id !== generation) return;
      starting = false;
      backend = active;
      if (!active) {
        set({ errorMessage: null, isConfigured: false, status: "unconfigured", user: null });
        return;
      }
      const onError = (error: unknown) => {
        if (id !== generation) return;
        set({ errorMessage: errorMessageFor(error), isConfigured: true, status: "error", user: null });
      };
      unsubscribe = active.onAuthStateChanged((user) => {
        if (id !== generation) return;
        set({ errorMessage: null, isConfigured: true, status: user ? "signed_in" : "signed_out", user });
      }, onError);
      void active.completeRedirectSignIn?.().catch(onError);
    }

    return {
      errorMessage: null,
      isConfigured: false,
      status: "loading",
      user: null,
      start: () => {
        if (starting || unsubscribe) return;
        const id = ++generation;
        starting = true;
        set({ errorMessage: null, isConfigured: true, status: "loading" });
        try {
          const active = backend ?? options.createBackend?.() ?? null;
          if (active instanceof Promise) {
            void active.then((result) => subscribe(id, result)).catch((error) => failedToStart(id, error));
          } else {
            subscribe(id, active);
          }
        } catch (error) {
          failedToStart(id, error);
        }
      },
      stop: () => {
        generation++;
        starting = false;
        unsubscribe?.();
        unsubscribe = null;
      },
      signInWithGoogle: async () => {
        if (get().status === "loading") return;
        if (!backend) {
          if (get().status === "unconfigured") {
            set({ errorMessage: "Cloud sign-in is not configured for this build." });
          }
          return;
        }
        const id = generation;
        set({ errorMessage: null });
        try {
          // Do not await a download before opening a popup. The provider has
          // already loaded when this control becomes available.
          await backend.signInWithGoogle();
        } catch (error) {
          if (id === generation) set({ errorMessage: errorMessageFor(error), status: "error" });
        }
      },
      signOut: async () => {
        if (!backend) return;
        const id = generation;
        set({ errorMessage: null });
        try {
          await backend.signOut();
        } catch (error) {
          if (id === generation) set({ errorMessage: errorMessageFor(error), status: "error" });
        }
      },
    };
  });

  return store;
}

export const cloudAuthStore = createCloudAuthStore({
  createBackend: () => {
    // Reject a mixed emulator/production environment even on unconfigured builds.
    firebaseEmulatorsFromEnv(import.meta.env);
    if (!isFirebaseConfigured()) return null;
    return import("./firebase_auth").then(({ createConfiguredAuthBackend }) => createConfiguredAuthBackend());
  },
});
