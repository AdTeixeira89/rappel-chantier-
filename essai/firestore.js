// Mode local (npm run local / npm run essai) : remplace Firestore par une base IndexedDB dans le navigateur.
// Les données restent sur l'appareil ; pas de synchronisation. Même interface que les fonctions Firestore utilisées par l'app.
const NOM_BASE = import.meta.env.MODE === "telephone" ? "rappel-chantier" : "rappel-chantier-essai";
let base = {};
const ecouteurs = new Set();
const id20 = () => Array.from({ length: 20 }, () => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(Math.random() * 62)]).join("");

// --- IndexedDB : un enregistrement par document, clé = chemin ---
const ouvrir = () => new Promise((ok, ko) => {
  const r = indexedDB.open(NOM_BASE, 1);
  r.onupgradeneeded = () => r.result.createObjectStore("docs");
  r.onsuccess = () => ok(r.result);
  r.onerror = () => ko(r.error);
});
let idb = null;
const pret = (async () => {
  try {
    idb = await ouvrir();
    await new Promise((ok) => {
      const t = idb.transaction("docs").objectStore("docs").openCursor();
      t.onsuccess = () => { const c = t.result; if (c) { base[c.key] = c.value; c.continue(); } else ok(); };
      t.onerror = () => ok();
    });
  } catch (e) {
    console.error("Stockage local indisponible", e);
  }
})();
// File d'écriture : chaque modification est enregistrée dans l'ordre.
let file = Promise.resolve();
const persister = (ecritures) => {
  file = file.then(() => pret).then(() => new Promise((ok) => {
    if (!idb) return ok();
    const tx = idb.transaction("docs", "readwrite"), st = tx.objectStore("docs");
    for (const [p, v] of ecritures) v === undefined ? st.delete(p) : st.put(v, p);
    tx.oncomplete = ok;
    tx.onerror = () => { console.error(tx.error); ok(); };
  }));
  return file;
};

const TS = "__ts";
const versStockage = (v) => {
  if (v && v[TS] === true) return { [TS]: new Date().toISOString() };
  if (Array.isArray(v)) return v.map(versStockage);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, versStockage(x)]));
  return v;
};
const versLecture = (v) => {
  if (v && typeof v === "object" && typeof v[TS] === "string") { const d = new Date(v[TS]); return { toDate: () => d, seconds: Math.floor(d / 1000) }; }
  if (Array.isArray(v)) return v.map(versLecture);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, versLecture(x)]));
  return v;
};
const notifier = () => queueMicrotask(() => ecouteurs.forEach((f) => f()));

export const persistentLocalCache = () => ({});
export const persistentMultipleTabManager = () => ({});
export const connectFirestoreEmulator = () => {};
export const initializeFirestore = () => ({ local: true });
export const getFirestore = () => ({ local: true });
export const serverTimestamp = () => ({ [TS]: true });

export function collection(_db, ...segs) { return { type: "col", path: segs.join("/") }; }
export function doc(a, ...segs) {
  const path = a?.type === "col" ? a.path + "/" + (segs[0] || id20()) : segs.join("/");
  return { type: "doc", path, id: path.split("/").pop() };
}
export const orderBy = (champ, sens) => ({ orderBy: champ, sens });
export const limit = (n) => ({ limit: n });
export const query = (ref, ...c) => ({ ...ref, contraintes: c });

const enfants = (col) => Object.keys(base).filter((p) => p.startsWith(col + "/") && !p.slice(col.length + 1).includes("/"));
const snapDoc = (path) => ({ id: path.split("/").pop(), exists: () => path in base, data: () => (path in base ? versLecture(base[path]) : undefined), metadata: { hasPendingWrites: false, fromCache: false } });
const snapCol = (ref) => {
  let docs = enfants(ref.path).map(snapDoc);
  for (const c of ref.contraintes || []) {
    if (c.orderBy) docs.sort((a, b) => String(base[ref.path + "/" + a.id]?.[c.orderBy]?.[TS] ?? "").localeCompare(String(base[ref.path + "/" + b.id]?.[c.orderBy]?.[TS] ?? "")) * (c.sens === "desc" ? -1 : 1));
    if (c.limit) docs = docs.slice(0, c.limit);
  }
  return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false } };
};

export function onSnapshot(ref, a, b) {
  const next = typeof a === "function" ? a : b;
  const f = () => { try { next(ref.type === "doc" ? snapDoc(ref.path) : snapCol(ref)); } catch (e) { console.error(e); } };
  ecouteurs.add(f);
  pret.then(f);
  return () => ecouteurs.delete(f);
}
const fusion = (a, b) => ({ ...(a || {}), ...b });
const ecrire = (path, valeur) => { if (valeur === undefined) delete base[path]; else base[path] = valeur; return [path, valeur]; };
export async function setDoc(ref, data, o = {}) { await pret; const e = ecrire(ref.path, versStockage(o.merge ? fusion(base[ref.path], data) : data)); notifier(); return persister([e]); }
export async function updateDoc(ref, patch) {
  await pret;
  if (!(ref.path in base)) throw Object.assign(new Error("absent"), { code: "not-found" });
  const e = ecrire(ref.path, fusion(base[ref.path], versStockage(patch))); notifier(); return persister([e]);
}
export async function deleteDoc(ref) { await pret; const e = ecrire(ref.path, undefined); notifier(); return persister([e]); }
export async function getDoc(ref) { await pret; return snapDoc(ref.path); }
export async function getDocs(ref) { await pret; return snapCol(ref); }
export function writeBatch() {
  const ops = [];
  return {
    set: (ref, d, o) => ops.push(() => ecrire(ref.path, versStockage(o?.merge ? fusion(base[ref.path], d) : d))),
    delete: (ref) => ops.push(() => ecrire(ref.path, undefined)),
    commit: async () => { await pret; const e = ops.map((f) => f()); notifier(); return persister(e); },
  };
}
