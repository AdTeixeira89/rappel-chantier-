// Mode local : pas de compte. L'application s'ouvre directement, les données restent sur ce téléphone.
// Mode essai (aperçu) : idem, avec un identifiant distinct.
const utilisateur = { uid: import.meta.env.MODE === "telephone" ? "local" : "essai", email: "" };
const auth = { currentUser: utilisateur, languageCode: "fr" };
const ecouteurs = new Set();

export const getAuth = () => auth;
export const connectAuthEmulator = () => {};
export function onAuthStateChanged(_a, f) { ecouteurs.add(f); queueMicrotask(() => f(auth.currentUser)); return () => ecouteurs.delete(f); }
export async function createUserWithEmailAndPassword() { return { user: utilisateur }; }
export async function signInWithEmailAndPassword() { return { user: utilisateur }; }
export async function signOut() {}
export async function sendPasswordResetEmail() {}
export const EmailAuthProvider = { credential: () => ({}) };
export async function reauthenticateWithCredential() {}
export async function deleteUser() {}
