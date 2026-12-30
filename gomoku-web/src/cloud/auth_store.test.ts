import { browserPopupRedirectResolver } from "firebase/auth";
import { describe, expect, it, vi } from "vitest";

import { createCloudAuthStore, type CloudAuthBackend, type CloudAuthUser } from "./auth_store";
import { redirectSignInSupported } from "./firebase_config";
import {
  type FirebaseAuthBackendOptions,
  createFirebaseAuthBackend,
  popupErrorShouldFallbackToRedirect,
  shouldPreferRedirectSignIn,
} from "./firebase_auth";
import type { FirebaseClients } from "./firebase";

const bryanUser: CloudAuthUser = {
  avatarUrl: "https://example.com/avatar.png",
  displayName: "Bryan",
  email: "bryan@example.com",
  providerIds: ["google.com"],
  uid: "uid-1",
};

function createFakeBackend(): CloudAuthBackend & {
  completeRedirectSignIn: ReturnType<typeof vi.fn>;
  emitError: (error: Error) => void;
  emitUser: (user: CloudAuthUser | null) => void;
  unsubscribe: ReturnType<typeof vi.fn>;
} {
  let onUser: ((user: CloudAuthUser | null) => void) | null = null;
  let onError: ((error: Error) => void) | null = null;
  const unsubscribe = vi.fn();

  return {
    completeRedirectSignIn: vi.fn().mockResolvedValue(undefined),
    emitError: (error) => {
      onError?.(error);
    },
    emitUser: (user) => {
      onUser?.(user);
    },
    onAuthStateChanged: (nextUser, nextError) => {
      onUser = nextUser;
      onError = nextError;
      return unsubscribe;
    },
    signInWithGoogle: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    unsubscribe,
  };
}

function fakeFirebaseClients(): FirebaseClients {
  return {
    app: {},
    auth: {},
    authDomain: "gomoku2d.firebaseapp.com",
    firestore: {},
    providers: {
      github: {},
      google: {},
    },
  } as FirebaseClients;
}

describe("createCloudAuthStore", () => {
  it("ignores a late factory after stop and never opens a popup in a loading session", async () => {
    const slow = createFakeBackend();
    const current = createFakeBackend();
    let resolve!: (backend: CloudAuthBackend) => void;
    const pending = new Promise<CloudAuthBackend>((done) => { resolve = done; });
    const createBackend = vi.fn().mockReturnValueOnce(pending).mockReturnValueOnce(current);
    const store = createCloudAuthStore({ createBackend });
    store.getState().start();
    store.getState().start();
    expect(store.getState().status).toBe("loading");
    expect(createBackend).toHaveBeenCalledOnce();
    await store.getState().signInWithGoogle();
    store.getState().stop();
    store.getState().start();
    current.emitUser(bryanUser);
    resolve(slow);
    await pending;
    expect(store.getState().user).toBe(bryanUser);
    expect(slow.completeRedirectSignIn).not.toHaveBeenCalled();
    expect(slow.signInWithGoogle).not.toHaveBeenCalled();
    store.getState().stop();
    current.emitError(new Error("expired observer"));
    expect(store.getState().user).toBe(bryanUser);
    expect(current.unsubscribe).toHaveBeenCalledOnce();
  });

  it("handles a failed download without starting a session and can restart", async () => {
    const backend = createFakeBackend();
    const createBackend = vi.fn().mockRejectedValueOnce(new Error("unreachable")).mockResolvedValueOnce(backend);
    const store = createCloudAuthStore({ createBackend });
    store.getState().start();
    await vi.waitFor(() => expect(store.getState()).toMatchObject({
      isConfigured: false, status: "error", errorMessage: "unreachable", user: null,
    }));
    store.getState().start();
    await vi.waitFor(() => expect(backend.completeRedirectSignIn).toHaveBeenCalledOnce());
    backend.emitUser(null);
    expect(store.getState()).toMatchObject({ isConfigured: true, status: "signed_out", errorMessage: null });
  });

  it("contains synchronous configuration errors and stale redirect failures", async () => {
    const backend = createFakeBackend();
    let reject!: (error: Error) => void;
    backend.completeRedirectSignIn.mockReturnValueOnce(new Promise<void>((_, fail) => { reject = fail; }));
    const createBackend = vi.fn().mockImplementationOnce(() => { throw new Error("mixed config"); })
      .mockReturnValueOnce(backend);
    const store = createCloudAuthStore({ createBackend });
    store.getState().start();
    expect(store.getState()).toMatchObject({ isConfigured: false, status: "error" });
    store.getState().start();
    store.getState().stop();
    store.getState().start();
    backend.emitUser(bryanUser);
    reject(new Error("previous redirect failed"));
    await Promise.resolve();
    expect(store.getState()).toMatchObject({ status: "signed_in", user: bryanUser });
  });

  it("stays unconfigured when no Firebase backend is available", async () => {
    const store = createCloudAuthStore({ createBackend: () => null });

    store.getState().start();
    expect(store.getState()).toMatchObject({
      isConfigured: false,
      status: "unconfigured",
      user: null,
    });

    await store.getState().signInWithGoogle();
    expect(store.getState()).toMatchObject({
      errorMessage: "Cloud sign-in is not configured for this build.",
      status: "unconfigured",
    });
  });

  it("subscribes to auth state and signs in/out through the backend", async () => {
    const backend = createFakeBackend();
    const store = createCloudAuthStore({ backend });

    store.getState().start();
    expect(store.getState()).toMatchObject({
      isConfigured: true,
      status: "loading",
    });

    backend.emitUser(null);
    expect(store.getState()).toMatchObject({
      status: "signed_out",
      user: null,
    });

    backend.emitUser(bryanUser);
    expect(store.getState()).toMatchObject({
      status: "signed_in",
      user: bryanUser,
    });

    await store.getState().signInWithGoogle();
    await store.getState().signOut();
    expect(backend.signInWithGoogle).toHaveBeenCalledTimes(1);
    expect(backend.signOut).toHaveBeenCalledTimes(1);
    expect(backend.completeRedirectSignIn).toHaveBeenCalledTimes(1);

    store.getState().stop();
    expect(backend.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("surfaces redirect sign-in completion errors", async () => {
    const backend = createFakeBackend();
    backend.completeRedirectSignIn.mockRejectedValueOnce(new Error("redirect failed"));
    const store = createCloudAuthStore({ backend });

    store.getState().start();
    await Promise.resolve();

    expect(store.getState()).toMatchObject({
      errorMessage: "redirect failed",
      status: "error",
      user: null,
    });
  });

  it("surfaces backend auth errors", () => {
    const backend = createFakeBackend();
    const store = createCloudAuthStore({ backend });

    store.getState().start();
    backend.emitError(new Error("popup blocked"));

    expect(store.getState()).toMatchObject({
      errorMessage: "popup blocked",
      status: "error",
      user: null,
    });
  });
});

describe("Firebase auth sign-in strategy", () => {
  it("only treats redirect sign-in as safe on same-origin auth helpers or local development", () => {
    expect(redirectSignInSupported("gomoku2d.byebyebryan.com", {
      hostname: "gomoku2d.byebyebryan.com",
    })).toBe(true);
    expect(redirectSignInSupported("gomoku2d.firebaseapp.com", {
      hostname: "gomoku2d.byebyebryan.com",
    })).toBe(false);
    expect(redirectSignInSupported("gomoku2d.firebaseapp.com", {
      hostname: "localhost",
    })).toBe(true);
  });

  it("uses the public host policy for a built loopback preview", () => {
    vi.stubEnv("DEV", false);
    try {
      for (const hostname of ["localhost", "127.0.0.1", "[::1]", "::1"]) {
        expect(redirectSignInSupported("auth.example.test", { hostname })).toBe(false);
        expect(redirectSignInSupported(hostname, { hostname })).toBe(true);
      }
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("identifies environments that would prefer redirect when redirect support is safe", () => {
    expect(shouldPreferRedirectSignIn({
      embedded: true,
      maxTouchPoints: 0,
      pointerCoarse: false,
      userAgentMobile: false,
    })).toBe(true);
    expect(shouldPreferRedirectSignIn({
      embedded: false,
      maxTouchPoints: 0,
      pointerCoarse: false,
      userAgentMobile: true,
    })).toBe(true);
    expect(shouldPreferRedirectSignIn({
      embedded: false,
      maxTouchPoints: 2,
      pointerCoarse: true,
      userAgentMobile: false,
    })).toBe(true);
    expect(shouldPreferRedirectSignIn({
      embedded: false,
      maxTouchPoints: 0,
      pointerCoarse: false,
      userAgentMobile: false,
    })).toBe(false);
  });

  it("falls back to redirect only for popup-specific failures", () => {
    expect(popupErrorShouldFallbackToRedirect({ code: "auth/popup-blocked" })).toBe(true);
    expect(popupErrorShouldFallbackToRedirect({
      code: "auth/operation-not-supported-in-this-environment",
    })).toBe(true);
    expect(popupErrorShouldFallbackToRedirect({ code: "auth/cancelled-popup-request" })).toBe(false);
    expect(popupErrorShouldFallbackToRedirect({ code: "auth/popup-closed-by-user" })).toBe(false);
    expect(popupErrorShouldFallbackToRedirect(new Error("network failed"))).toBe(false);
  });

  it("uses redirect directly when the environment prefers redirect", async () => {
    const signInWithPopup = vi.fn().mockResolvedValue(undefined);
    const signInWithRedirect = vi.fn().mockResolvedValue(undefined);
    const backend = createFirebaseAuthBackend(fakeFirebaseClients(), {
      getRedirectResult: vi.fn().mockResolvedValue(null) as FirebaseAuthBackendOptions["getRedirectResult"],
      prefersRedirectSignIn: () => true,
      redirectSignInSupported: () => true,
      signInWithPopup: signInWithPopup as FirebaseAuthBackendOptions["signInWithPopup"],
      signInWithRedirect: signInWithRedirect as FirebaseAuthBackendOptions["signInWithRedirect"],
    });

    await backend.signInWithGoogle();

    expect(signInWithPopup).not.toHaveBeenCalled();
    expect(signInWithRedirect).toHaveBeenCalledTimes(1);
  });

  it("uses popup first when redirect is not safe for the current host", async () => {
    const signInWithPopup = vi.fn().mockResolvedValue(undefined);
    const signInWithRedirect = vi.fn().mockResolvedValue(undefined);
    const clients = fakeFirebaseClients();
    const backend = createFirebaseAuthBackend(clients, {
      getRedirectResult: vi.fn().mockResolvedValue(null) as FirebaseAuthBackendOptions["getRedirectResult"],
      prefersRedirectSignIn: () => true,
      redirectSignInSupported: () => false,
      signInWithPopup: signInWithPopup as FirebaseAuthBackendOptions["signInWithPopup"],
      signInWithRedirect: signInWithRedirect as FirebaseAuthBackendOptions["signInWithRedirect"],
    });

    await backend.signInWithGoogle();

    expect(signInWithPopup).toHaveBeenCalledTimes(1);
    expect(signInWithPopup).toHaveBeenCalledWith(clients.auth, clients.providers.google, browserPopupRedirectResolver);
    expect(signInWithRedirect).not.toHaveBeenCalled();
  });

  it("skips redirect completion when redirect is not safe for the current host", async () => {
    const getRedirectResult = vi.fn().mockResolvedValue(null);
    const backend = createFirebaseAuthBackend(fakeFirebaseClients(), {
      getRedirectResult: getRedirectResult as FirebaseAuthBackendOptions["getRedirectResult"],
      redirectSignInSupported: () => false,
    });

    await backend.completeRedirectSignIn?.();

    expect(getRedirectResult).not.toHaveBeenCalled();
  });

  it("falls back to redirect when popup is blocked", async () => {
    const signInWithPopup = vi.fn().mockRejectedValue({ code: "auth/popup-blocked" });
    const signInWithRedirect = vi.fn().mockResolvedValue(undefined);
    const backend = createFirebaseAuthBackend(fakeFirebaseClients(), {
      getRedirectResult: vi.fn().mockResolvedValue(null) as FirebaseAuthBackendOptions["getRedirectResult"],
      prefersRedirectSignIn: () => false,
      redirectSignInSupported: () => true,
      signInWithPopup: signInWithPopup as FirebaseAuthBackendOptions["signInWithPopup"],
      signInWithRedirect: signInWithRedirect as FirebaseAuthBackendOptions["signInWithRedirect"],
    });

    await backend.signInWithGoogle();

    expect(signInWithPopup).toHaveBeenCalledTimes(1);
    expect(signInWithRedirect).toHaveBeenCalledTimes(1);
  });

  it("does not redirect after popup failure when redirect is not safe for the current host", async () => {
    const popupError = { code: "auth/popup-blocked" };
    const signInWithPopup = vi.fn().mockRejectedValue(popupError);
    const signInWithRedirect = vi.fn().mockResolvedValue(undefined);
    const backend = createFirebaseAuthBackend(fakeFirebaseClients(), {
      getRedirectResult: vi.fn().mockResolvedValue(null) as FirebaseAuthBackendOptions["getRedirectResult"],
      prefersRedirectSignIn: () => false,
      redirectSignInSupported: () => false,
      signInWithPopup: signInWithPopup as FirebaseAuthBackendOptions["signInWithPopup"],
      signInWithRedirect: signInWithRedirect as FirebaseAuthBackendOptions["signInWithRedirect"],
    });

    await expect(backend.signInWithGoogle()).rejects.toBe(popupError);

    expect(signInWithPopup).toHaveBeenCalledTimes(1);
    expect(signInWithRedirect).not.toHaveBeenCalled();
  });

  it("does not redirect after an intentional popup close", async () => {
    const popupError = { code: "auth/popup-closed-by-user" };
    const signInWithPopup = vi.fn().mockRejectedValue(popupError);
    const signInWithRedirect = vi.fn().mockResolvedValue(undefined);
    const backend = createFirebaseAuthBackend(fakeFirebaseClients(), {
      getRedirectResult: vi.fn().mockResolvedValue(null) as FirebaseAuthBackendOptions["getRedirectResult"],
      prefersRedirectSignIn: () => false,
      redirectSignInSupported: () => true,
      signInWithPopup: signInWithPopup as FirebaseAuthBackendOptions["signInWithPopup"],
      signInWithRedirect: signInWithRedirect as FirebaseAuthBackendOptions["signInWithRedirect"],
    });

    await expect(backend.signInWithGoogle()).rejects.toBe(popupError);

    expect(signInWithPopup).toHaveBeenCalledTimes(1);
    expect(signInWithRedirect).not.toHaveBeenCalled();
  });
});
