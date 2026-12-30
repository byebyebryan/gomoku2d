// @vitest-environment-options { "url": "https://play.example.test/" }
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
} from "firebase/auth";

vi.mock("firebase/app", () => ({ initializeApp: vi.fn(() => ({ name: "test" })) }));
vi.mock("firebase/auth", async (original) => ({
  ...await original<typeof import("firebase/auth")>(),
  initializeAuth: vi.fn(() => ({})),
  getAuth: vi.fn(() => ({})),
}));
vi.mock("firebase/firestore", () => ({ getFirestore: vi.fn(() => ({})) }));

describe("Firebase client startup", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    for (const name of ["API_KEY", "APP_ID", "MESSAGING_SENDER_ID", "PROJECT_ID", "STORAGE_BUCKET"]) {
      vi.stubEnv("VITE_FIREBASE_" + name, "fixture");
    }
    for (const name of ["EMULATORS", "AUTH_EMULATOR_PORT", "FIRESTORE_EMULATOR_PORT"]) {
      vi.stubEnv("VITE_FIREBASE_" + name, undefined);
    }
  });
  afterEach(() => { vi.unstubAllEnvs(); });

  it("restores saved accounts without the redirect helper on popup-only hosts", async () => {
    vi.stubEnv("VITE_FIREBASE_AUTH_DOMAIN", "auth.example.test");
    const { getFirebaseClients } = await import("./firebase");
    const clients = getFirebaseClients();
    expect(clients).not.toBeNull();
    expect(getFirebaseClients()).toBe(clients);
    expect(getAuth).not.toHaveBeenCalled();
    expect(initializeAuth).toHaveBeenCalledExactlyOnceWith(clients?.app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
    });
  });

  it("keeps Firebase's redirect resolver on a same-host helper", async () => {
    vi.stubEnv("VITE_FIREBASE_AUTH_DOMAIN", "play.example.test");
    const { getFirebaseClients } = await import("./firebase");
    const clients = getFirebaseClients();
    expect(getAuth).toHaveBeenCalledExactlyOnceWith(clients?.app);
    expect(initializeAuth).not.toHaveBeenCalled();
  });
});
