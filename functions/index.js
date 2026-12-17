// Fonctions serveur de Rappel Chantier (Firebase Functions v2, région europe-west1).
// - envoyerRappels : chaque matin à 8 h (heure de Paris), e-mails et SMS de rappel, sans doublon possible.
// - reponseRappel  : page publique ouverte par le lien du rappel ; le client demande un rendez-vous en un clic.
// - nettoyerCompte : à la suppression d'un compte, efface toutes ses données restantes.
// Les clés d'envoi (Brevo) sont des secrets Firebase : elles ne sont jamais dans le code ni dans le navigateur.
import { onSchedule } from "firebase-functions/v2/scheduler";
import { onRequest } from "firebase-functions/v2/https";
import { defineSecret, defineString } from "firebase-functions/params";
import * as v1 from "firebase-functions/v1";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { randomBytes } from "node:crypto";
import { traiterArtisan } from "./src/rappels-auto.js";
import { envoyerBrevo } from "./src/brevo.js";
import { pageReponse } from "./src/page.js";

initializeApp();
const db = getFirestore();
const BREVO_API_KEY = defineSecret("BREVO_API_KEY");
const EXPEDITEUR_EMAIL = defineString("EXPEDITEUR_EMAIL", { description: "Adresse d'envoi validée chez Brevo, ex. rappels@votre-domaine.fr" });
const BASE_URL = defineString("BASE_URL", { description: "Adresse publique de l'app, ex. https://rappel-chantier.web.app" });
const REGION = "europe-west1";

const jourParis = () => new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const lireCol = async (uid, col) => (await db.collection(`artisans/${uid}/${col}`).get()).docs.map((d) => ({ id: d.id, ...d.data() }));

export const envoyerRappels = onSchedule({ schedule: "0 8 * * *", timeZone: "Europe/Paris", region: REGION, secrets: [BREVO_API_KEY], timeoutSeconds: 540 }, async () => {
  const jour = jourParis();
  const artisans = await db.collection("artisans").get();
  for (const a of artisans.docs) {
    const profil = a.data(), uid = a.id;
    const r = profil.reglages || {};
    if (r.email === false && !r.sms) continue;
    const donnees = { profil, clients: await lireCol(uid, "clients"), equipements: await lireCol(uid, "equipements"), interventions: await lireCol(uid, "interventions"), rappels: await lireCol(uid, "rappels") };
    const bilan = await traiterArtisan({
      donnees, jour, baseUrl: BASE_URL.value(),
      jeton: () => randomBytes(18).toString("base64url"),
      // Anti-doublon strict : l'identifiant du document est déterministe (équipement + échéance + canal),
      // et la réservation se fait dans une transaction.
      reserver: (id, data) => db.runTransaction(async (tx) => {
        const ref = db.doc(`artisans/${uid}/rappels/${id}`);
        const s = await tx.get(ref);
        if (s.exists && s.data().etat !== "echec") return false;
        tx.set(ref, { ...data, majLe: FieldValue.serverTimestamp() });
        tx.set(db.doc(`confirmations/${data.jeton}`), { uid, rappelId: id, clientId: data.clientId, equipementId: data.equipementId, cree: FieldValue.serverTimestamp() });
        return true;
      }),
      envoyer: (envoi) => envoyerBrevo(envoi, { cle: BREVO_API_KEY.value(), expediteur: EXPEDITEUR_EMAIL.value() }),
      conclure: (id, patch) => db.doc(`artisans/${uid}/rappels/${id}`).update({ ...patch, majLe: FieldValue.serverTimestamp() }),
      journaliser: (e) => db.collection(`artisans/${uid}/envois`).add(e).then(() => {}),
    });
    await db.collection(`artisans/${uid}/journal`).add({ action: "rappels_auto", detail: bilan, le: FieldValue.serverTimestamp(), par: "serveur" });
  }
});

// Lien du rappel : /r/<jeton>. GET affiche la page, POST enregistre la réponse du client.
export const reponseRappel = onRequest({ region: REGION, cors: false }, async (req, res) => {
  const tok = String(req.path.split("/").pop() || "").replace(/[^A-Za-z0-9_-]/g, "");
  const conf = tok ? await db.doc(`confirmations/${tok}`).get() : null;
  if (!conf?.exists) return res.status(404).send(pageReponse({ etat: "inconnu" }));
  const { uid, rappelId, clientId } = conf.data();
  const profil = (await db.doc(`artisans/${uid}`).get()).data() || {};
  const qui = profil.entreprise || profil.nom || "votre artisan";
  if (req.method === "POST") {
    const choix = String(req.body?.choix || "");
    if (!["rdv", "deja_fait"].includes(choix)) return res.status(400).send(pageReponse({ etat: "inconnu" }));
    await db.doc(`artisans/${uid}/rappels/${rappelId}`).set({ reponse: choix === "rdv" ? "confirme" : "deja_fait", etat: "repondu", reponduLe: new Date().toISOString() }, { merge: true });
    await db.collection(`artisans/${uid}/journal`).add({ action: "reponse_client", detail: { clientId, choix }, le: FieldValue.serverTimestamp(), par: "client" });
    return res.send(pageReponse({ etat: "merci", qui, choix, tel: profil.tel }));
  }
  return res.send(pageReponse({ etat: "question", qui, tel: profil.tel }));
});

// Suppression du compte : efface tout ce qui reste (données, jetons de confirmation).
export const nettoyerCompte = v1.region(REGION).auth.user().onDelete(async (user) => {
  await db.recursiveDelete(db.doc(`artisans/${user.uid}`));
  const confs = await db.collection("confirmations").where("uid", "==", user.uid).get();
  const b = db.batch(); confs.docs.forEach((d) => b.delete(d.ref)); await b.commit();
});
