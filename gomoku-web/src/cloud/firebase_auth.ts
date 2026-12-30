import {
  getRedirectResult as firebaseGetRedirectResult,
  onAuthStateChanged,
  signInWithPopup as firebaseSignInWithPopup,
  signInWithRedirect as firebaseSignInWithRedirect,
  signOut as firebaseSignOut,
  browserPopupRedirectResolver,
  type User,
} from "firebase/auth";

import { getFirebaseClients, type FirebaseClients } from "./firebase";

import { redirectSignInSupported } from "./firebase_config";
import type { CloudAuthBackend, CloudAuthUser } from "./auth_store";

export interface CloudAuthSignInEnvironment {
  embedded: boolean;
  maxTouchPoints: number;
  pointerCoarse: boolean;
  userAgentMobile: boolean;
}

export interface FirebaseAuthBackendOptions {
  getRedirectResult?: typeof firebaseGetRedirectResult;
  prefersRedirectSignIn?: () => boolean;
  popupErrorShouldFallbackToRedirect?: (error: unknown) => boolean;
  redirectSignInSupported?: () => boolean;
  signInWithPopup?: typeof firebaseSignInWithPopup;
  signInWithRedirect?: typeof firebaseSignInWithRedirect;
}

function displayNameForUser(user: Pick<CloudAuthUser, "displayName" | "email">): string {
  return user.displayName.trim() || user.email?.split("@")[0]?.trim() || "Player";
}

export function cloudAuthUserFromFirebaseUser(user: User): CloudAuthUser {
  return {
    avatarUrl: user.photoURL,
    displayName: displayNameForUser({
      displayName: user.displayName ?? "",
      email: user.email,
    }),
    email: user.email,
    providers: user.providerData.map((provider) => ({
      avatarUrl: provider.photoURL,
      displayName: provider.displayName,
      provider: provider.providerId,
    })),
    providerIds: user.providerData.map((provider) => provider.providerId),
    uid: user.uid,
  };
}

function embeddedWindow(): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function currentSignInEnvironment(): CloudAuthSignInEnvironment {
  const navigatorLike = globalThis.navigator as (Navigator & {
    userAgentData?: { mobile?: boolean };
  }) | undefined;

  return {
    embedded: embeddedWindow(),
    maxTouchPoints: navigatorLike?.maxTouchPoints ?? 0,
    pointerCoarse: typeof window !== "undefined"
      && typeof window.matchMedia === "function"
      && window.matchMedia("(pointer: coarse)").matches,
    userAgentMobile: navigatorLike?.userAgentData?.mobile === true,
  };
}

export function shouldPreferRedirectSignIn(
  environment: CloudAuthSignInEnvironment = currentSignInEnvironment(),
): boolean {
  return environment.embedded
    || environment.userAgentMobile
    || (environment.maxTouchPoints > 0 && environment.pointerCoarse);
}

function authErrorCode(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return null;
  }

  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : null;
}

export function popupErrorShouldFallbackToRedirect(error: unknown): boolean {
  return [
    "auth/operation-not-supported-in-this-environment",
    "auth/popup-blocked",
  ].includes(authErrorCode(error) ?? "");
}

export function createFirebaseAuthBackend(
  clients: FirebaseClients,
  options: FirebaseAuthBackendOptions = {},
): CloudAuthBackend {
  const getRedirectResult = options.getRedirectResult ?? firebaseGetRedirectResult;
  const prefersRedirectSignIn = options.prefersRedirectSignIn ?? shouldPreferRedirectSignIn;
  const popupShouldFallbackToRedirect = options.popupErrorShouldFallbackToRedirect ?? popupErrorShouldFallbackToRedirect;
  const redirectSupported = options.redirectSignInSupported ?? (() => redirectSignInSupported(clients.authDomain));
  const signInWithPopup = options.signInWithPopup ?? firebaseSignInWithPopup;
  const signInWithRedirect = options.signInWithRedirect ?? firebaseSignInWithRedirect;

  return {
    completeRedirectSignIn: async () => {
      if (redirectSupported()) {
        await getRedirectResult(clients.auth);
      }
    },
    onAuthStateChanged: (onUser, onError) =>
      onAuthStateChanged(
        clients.auth,
        (user) => {
          onUser(user ? cloudAuthUserFromFirebaseUser(user) : null);
        },
        onError,
      ),
    signInWithGoogle: async () => {
      const canUseRedirect = redirectSupported();

      if (canUseRedirect && prefersRedirectSignIn()) {
        await signInWithRedirect(clients.auth, clients.providers.google);
        return;
      }

      try {
        await signInWithPopup(clients.auth, clients.providers.google, browserPopupRedirectResolver);
      } catch (error) {
        if (!canUseRedirect || !popupShouldFallbackToRedirect(error)) {
          throw error;
        }

        await signInWithRedirect(clients.auth, clients.providers.google);
      }
    },
    signOut: async () => {
      await firebaseSignOut(clients.auth);
    },
  };
}

export function createConfiguredAuthBackend(): CloudAuthBackend | null {
  const clients = getFirebaseClients();
  return clients ? createFirebaseAuthBackend(clients) : null;
}
