import { initializeApp } from "firebase/app";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator } from "firebase/firestore";
import { getFunctions, connectFunctionsEmulator } from "firebase/functions";

// Configuration publique du projet Firebase (ce ne sont pas des secrets : la sécurité repose sur les règles Firestore).
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
export const modeEssai = import.meta.env.MODE === "essai";
// Mode local : application complète sans Firebase, données sur le téléphone uniquement.
export const modeLocal = import.meta.env.MODE === "telephone" || modeEssai;
export const configManquante = !modeLocal && (!config.apiKey || !config.projectId);

export const app = initializeApp(configManquante ? { apiKey: "demo", projectId: "demo-rappel", appId: "demo" } : config);
export const auth = getAuth(app);
auth.languageCode = "fr";

// Cache local persistant : la tournée et les bons restent utilisables sans réseau,
// les écritures sont mises en file d'attente et envoyées au retour de la connexion.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
export const functions = getFunctions(app, "europe-west1");

if (!modeLocal && (import.meta.env.VITE_USE_EMULATORS === "true" || configManquante)) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  connectFunctionsEmulator(functions, "127.0.0.1", 5001);
}
