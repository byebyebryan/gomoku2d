// Loaded only by cloud operations. The game and local replay codecs must not
// import this module synchronously.
import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  connectAuthEmulator,
  getAuth,
  GithubAuthProvider,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  type Auth,
} from "firebase/auth";
import { connectFirestoreEmulator, getFirestore, type Firestore } from "firebase/firestore";

import { firebaseConfigFromEnv, firebaseEmulatorsFromEnv, redirectSignInSupported } from "./firebase_config.js";

export { deleteDoc, doc, getDoc, runTransaction, serverTimestamp, setDoc } from "firebase/firestore";

export interface FirebaseClients {
  app: FirebaseApp;
  auth: Auth;
  authDomain: string;
  firestore: Firestore;
  providers: {
    github: GithubAuthProvider;
    google: GoogleAuthProvider;
  };
}

let cachedClients: FirebaseClients | null = null;

export function getFirebaseClients(): FirebaseClients | null {
  if (cachedClients) {
    return cachedClients;
  }

  const emulators = firebaseEmulatorsFromEnv(import.meta.env);
  if (emulators && !["localhost", "127.0.0.1", "[::1]"].includes(globalThis.location?.hostname)) {
    throw new Error("Firebase emulator builds can only run on loopback origins.");
  }
  const config = firebaseConfigFromEnv(import.meta.env);
  if (!config) {
    return null;
  }

  const app = initializeApp(config);
  // A popup-only host needs local session restoration at boot, but the
  // cross-origin helper can wait for the player's sign-in gesture.
  const auth = redirectSignInSupported(config.authDomain ?? "")
    ? getAuth(app)
    : initializeAuth(app, {
        persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
      });
  const firestore = getFirestore(app);
  if (emulators) {
    // Keep the emulator iframe and its popup on the same loopback site
    // as the client even when the configured Auth domain is different.
    const authHost = globalThis.location.hostname === "localhost" ? "localhost" : "127.0.0.1";
    connectAuthEmulator(auth, `http://${authHost}:${emulators.authPort}`, { disableWarnings: true });
    connectFirestoreEmulator(firestore, "127.0.0.1", emulators.firestorePort);
  }
  cachedClients = {
    app,
    auth,
    authDomain: config.authDomain ?? "",
    firestore,
    providers: {
      github: new GithubAuthProvider(),
      google: new GoogleAuthProvider(),
    },
  };

  return cachedClients;
}
