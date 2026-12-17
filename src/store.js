import { db, auth } from "./firebase.js";
import {
  doc, collection, onSnapshot, setDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp, query, orderBy, limit, getDocs,
} from "firebase/firestore";

// État en mémoire, alimenté en direct par Firestore (cache local compris).
export const S = {
  uid: null, profil: null, pret: false,
  clients: [], equipements: [], interventions: [], rappels: [], envois: [], medias: [], journal: [],
  enAttente: new Set(), // identifiants de documents dont l'écriture n'est pas encore confirmée par le serveur
  enLigne: navigator.onLine,
};
const COLLECTIONS = ["clients", "equipements", "interventions", "rappels", "envois", "journal"];
let abonnements = [], ecouteurs = new Set(), erreurHandler = () => {};

export const onChange = (f) => { ecouteurs.add(f); return () => ecouteurs.delete(f); };
export const onErreur = (f) => { erreurHandler = f; };
let planifie = false;
const notifier = () => {
  if (planifie) return;
  planifie = true;
  requestAnimationFrame(() => { planifie = false; ecouteurs.forEach((f) => f()); });
};
addEventListener("online", () => { S.enLigne = true; notifier(); });
addEventListener("offline", () => { S.enLigne = false; notifier(); });

const chemin = (col) => `artisans/${S.uid}/${col}`;
export const nouvelId = (col) => doc(collection(db, chemin(col))).id;

export function demarrer(uid) {
  arreter();
  S.uid = uid;
  let restants = COLLECTIONS.length + 1;
  const fini = () => { if (--restants === 0) { S.pret = true; notifier(); } };
  let profilPremier = true;
  abonnements.push(onSnapshot(doc(db, `artisans/${uid}`), { includeMetadataChanges: true }, (s) => {
    S.profil = s.exists() ? { id: s.id, ...s.data() } : null;
    if (profilPremier) { profilPremier = false; fini(); } else notifier();
  }, (e) => { erreurHandler(e); if (profilPremier) { profilPremier = false; fini(); } }));
  for (const col of COLLECTIONS) {
    const q = col === "journal" ? query(collection(db, chemin(col)), orderBy("le", "desc"), limit(200)) : collection(db, chemin(col));
    let premier = true;
    abonnements.push(onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
      S[col] = snap.docs.map((d) => {
        if (d.metadata.hasPendingWrites) S.enAttente.add(col + "/" + d.id); else S.enAttente.delete(col + "/" + d.id);
        return { id: d.id, ...d.data() };
      });
      if (premier) { premier = false; fini(); } else notifier();
    }, (e) => { erreurHandler(e); if (premier) { premier = false; fini(); } }));
  }
}
export function arreter() {
  abonnements.forEach((u) => u()); abonnements = [];
  Object.assign(S, { uid: null, profil: null, pret: false, clients: [], equipements: [], interventions: [], rappels: [], envois: [], medias: [], journal: [] });
  S.enAttente.clear();
}

// Les écritures ne sont jamais attendues : hors ligne, la promesse ne se résout qu'au retour du réseau.
// L'interface se met à jour tout de suite grâce au cache local.
const echec = (e) => erreurHandler(e);
const horodater = (data) => ({ ...data, majLe: serverTimestamp() });

export function enregistrer(col, data, { journal: action } = {}) {
  const id = data.id || nouvelId(col);
  const { id: _, ...reste } = data;
  const nouveau = !data.id;
  setDoc(doc(db, chemin(col), id), horodater(nouveau ? { ...reste, creeLe: serverTimestamp() } : reste), { merge: true }).catch(echec);
  if (action) tracer(action, { col, id });
  return id;
}
export function modifier(col, id, patch, { journal: action } = {}) {
  updateDoc(doc(db, chemin(col), id), horodater(patch)).catch(echec);
  if (action) tracer(action, { col, id, champs: Object.keys(patch) });
}
export function supprimer(col, id, { journal: action } = {}) {
  deleteDoc(doc(db, chemin(col), id)).catch(echec);
  if (action) tracer(action, { col, id });
}
export function profil(patch) {
  setDoc(doc(db, `artisans/${S.uid}`), horodater(patch), { merge: true }).catch(echec);
}
export function tracer(action, detail = {}) {
  const id = nouvelId("journal");
  setDoc(doc(db, chemin("journal"), id), {
    action, detail, le: serverTimestamp(), appareil: navigator.userAgent.slice(0, 120), par: auth.currentUser?.email || "",
  }).catch(() => {});
}
// Écritures groupées (données de démonstration, import CSV). Firestore limite un lot à 500 opérations.
export function lot(operations) {
  const envois = [];
  for (let i = 0; i < operations.length; i += 450) {
    const b = writeBatch(db);
    for (const op of operations.slice(i, i + 450)) {
      const ref = doc(db, chemin(op.col), op.id || nouvelId(op.col));
      if (op.supprimer) b.delete(ref);
      else b.set(ref, horodater({ ...op.data, creeLe: serverTimestamp() }), { merge: true });
    }
    envois.push(b.commit());
  }
  // Promesse résolue quand le serveur a tout reçu (ne pas l'attendre hors ligne).
  const p = Promise.all(envois);
  p.catch(echec);
  return p;
}

// Médias (photos, signatures) : documents à part, chargés à la demande.
const cacheMedias = new Map();
export function enregistrerMedia(dataUrl, meta) {
  const id = nouvelId("medias");
  cacheMedias.set(id, dataUrl);
  setDoc(doc(db, chemin("medias"), id), { data: dataUrl, ...meta, creeLe: serverTimestamp() }).catch(echec);
  return id;
}
export async function lireMedia(id) {
  if (cacheMedias.has(id)) return cacheMedias.get(id);
  const { getDoc } = await import("firebase/firestore");
  const s = await getDoc(doc(db, chemin("medias"), id));
  const v = s.exists() ? s.data().data : "";
  cacheMedias.set(id, v);
  return v;
}
export async function toutesLesDonnees() {
  const sortie = { profil: S.profil, exporteLe: new Date().toISOString() };
  for (const col of [...COLLECTIONS, "medias"]) {
    const snap = await getDocs(collection(db, chemin(col)));
    sortie[col] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }
  return sortie;
}
export async function idsDe(col) {
  const snap = await getDocs(collection(db, chemin(col)));
  return snap.docs.map((d) => d.id);
}
export const ecritEnAttente = (col, id) => S.enAttente.has(col + "/" + id);
