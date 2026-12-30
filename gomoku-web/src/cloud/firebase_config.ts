import type { FirebaseOptions } from "firebase/app";

export interface FirebaseConfigEnv {
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET?: string;
  readonly VITE_FIREBASE_EMULATORS?: string;
  readonly VITE_FIREBASE_AUTH_EMULATOR_PORT?: string;
  readonly VITE_FIREBASE_FIRESTORE_EMULATOR_PORT?: string;
}

const requiredEnvKeys: Array<keyof FirebaseConfigEnv> = [
  "VITE_FIREBASE_API_KEY",
  "VITE_FIREBASE_APP_ID",
  "VITE_FIREBASE_AUTH_DOMAIN",
  "VITE_FIREBASE_MESSAGING_SENDER_ID",
  "VITE_FIREBASE_PROJECT_ID",
  "VITE_FIREBASE_STORAGE_BUCKET",
];

function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function firebaseEmulatorsFromEnv(env: FirebaseConfigEnv): {
  authPort: number;
  firestorePort: number;
} | null {
  const values = [env.VITE_FIREBASE_EMULATORS, env.VITE_FIREBASE_AUTH_EMULATOR_PORT,
    env.VITE_FIREBASE_FIRESTORE_EMULATOR_PORT].map(clean);
  if (values.every((value) => value === undefined)) return null;
  const validPort = (value: string | undefined) => value !== undefined
    && /^\d+$/.test(value) && Number(value) >= 1024 && Number(value) <= 65535;
  if (values[0] !== "1" || !validPort(values[1]) || !validPort(values[2])
    || values[1] === values[2] || !/^demo-[a-z0-9-]+$/.test(clean(env.VITE_FIREBASE_PROJECT_ID) ?? "")
    || !["localhost", "127.0.0.1"].includes(clean(env.VITE_FIREBASE_AUTH_DOMAIN) ?? "")
    || firebaseConfigFromEnv(env) === null) {
    throw new Error("Firebase emulator mode requires complete loopback configuration and a demo- project.");
  }
  return { authPort: Number(values[1]), firestorePort: Number(values[2]) };
}

export function firebaseConfigFromEnv(env: FirebaseConfigEnv): FirebaseOptions | null {
  const missing = requiredEnvKeys.some((key) => clean(env[key]) === undefined);
  if (missing) {
    return null;
  }

  return {
    apiKey: clean(env.VITE_FIREBASE_API_KEY),
    appId: clean(env.VITE_FIREBASE_APP_ID),
    authDomain: clean(env.VITE_FIREBASE_AUTH_DOMAIN),
    messagingSenderId: clean(env.VITE_FIREBASE_MESSAGING_SENDER_ID),
    projectId: clean(env.VITE_FIREBASE_PROJECT_ID),
    storageBucket: clean(env.VITE_FIREBASE_STORAGE_BUCKET),
  };
}

export function redirectSignInSupported(
  authDomain: string,
  locationLike: Pick<Location, "hostname"> | null = typeof window === "undefined" ? null : window.location,
): boolean {
  const currentHost = locationLike?.hostname.trim().toLowerCase();
  const configuredAuthHost = authDomain.trim().toLowerCase();

  if (!currentHost || !configuredAuthHost) {
    return false;
  }

  if (currentHost === configuredAuthHost) {
    return true;
  }

  // A built preview should exercise the same popup and session restoration
  // as the public site when the Auth helper has a different hostname.
  return import.meta.env.DEV && (
    currentHost === "localhost" || currentHost === "127.0.0.1" || currentHost === "[::1]" || currentHost === "::1"
  );
}

export function isFirebaseConfigured(): boolean {
  return firebaseConfigFromEnv(import.meta.env) !== null;
}
