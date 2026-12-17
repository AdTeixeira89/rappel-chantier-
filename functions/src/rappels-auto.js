// Orchestration des rappels automatiques pour un artisan, sans dépendance à Firebase (testable).
// Les accès aux données et à l'envoi sont injectés par index.js.
import { rappelsProgrammes, remplir } from "./domain/rappels.js";
import { fLong } from "./domain/dates.js";

/**
 * @param {object} p
 * @param {object} p.donnees   { profil, clients, equipements, interventions, rappels }
 * @param {string} p.jour      AAAA-MM-JJ
 * @param {(id, data) => Promise<boolean>} p.reserver  crée le rappel s'il n'existe pas (ou s'il est en échec) dans une transaction ; false sinon
 * @param {(envoi) => Promise<{ok:boolean, erreur?:string, idFournisseur?:string}>} p.envoyer
 * @param {(id, patch) => Promise<void>} p.conclure  met à jour le rappel après l'envoi
 * @param {(entree) => Promise<void>} p.journaliser   journal des envois (preuve)
 * @param {() => string} p.jeton  génère un jeton de confirmation
 * @param {string} p.baseUrl
 * @param {number} [p.maxSms]  plafond de SMS par passage (contrôle des coûts)
 */
export async function traiterArtisan({ donnees, jour, reserver, envoyer, conclure, journaliser, jeton, baseUrl, maxSms = 50 }) {
  const reglages = { avanceJours: 30, email: true, sms: false, ...(donnees.profil?.reglages || {}) };
  const liste = rappelsProgrammes({ ...donnees, jour, reglages });
  const bilan = { envoyes: 0, echecs: 0, ignores: 0 };
  let sms = 0;
  for (const r of liste) {
    if (r.canal === "sms" && sms >= maxSms) { bilan.ignores++; continue; }
    const tok = jeton();
    const ok = await reserver(r.id, { canal: r.canal, clientId: r.clientId, equipementId: r.equipementId, echeance: r.echeance, etat: "en_cours", jeton: tok, le: jour });
    if (!ok) { bilan.ignores++; continue; } // déjà envoyé (ou en cours ailleurs) : jamais deux fois
    const v = {
      artisan: donnees.profil?.nom || "", entreprise: donnees.profil?.entreprise || "", client: r.client.nom,
      prestation: (r.equipement.prestation || "entretien").toLowerCase(), echeance: fLong(r.echeance), lien: `${baseUrl}/r/${tok}`,
    };
    const envoi = r.canal === "email"
      ? { canal: "email", a: r.client.email, sujet: remplir("Votre {prestation} arrive à échéance", v), texte: remplir(reglages.modeleEmail || DEFAUT_EMAIL, v), repondreA: donnees.profil?.email, nomExpediteur: v.entreprise || v.artisan }
      : { canal: "sms", a: r.client.tel, texte: remplir(reglages.modeleSms || DEFAUT_SMS, v) + (reglages.modeleSms?.includes("{lien}") ? "" : " " + v.lien), nomExpediteur: (v.entreprise || v.artisan).slice(0, 11) };
    if (r.canal === "sms") sms++;
    let res;
    try { res = await envoyer(envoi); } catch (e) { res = { ok: false, erreur: String(e?.message || e) }; }
    await conclure(r.id, res.ok ? { etat: "envoye", envoyeLe: new Date().toISOString() } : { etat: "echec", erreur: res.erreur || "Envoi refusé" });
    await journaliser({ rappelId: r.id, clientId: r.clientId, canal: r.canal, destinataire: envoi.a, etat: res.ok ? "envoye" : "echec", erreur: res.ok ? "" : (res.erreur || ""), idFournisseur: res.idFournisseur || "", le: new Date().toISOString() });
    res.ok ? bilan.envoyes++ : bilan.echecs++;
  }
  return bilan;
}

const DEFAUT_EMAIL = "Bonjour {client},\n\nVotre {prestation} arrive à échéance le {echeance}. Pour convenir d’un rendez-vous, il suffit de répondre en un clic :\n{lien}\n\nBien cordialement,\n{artisan} — {entreprise}";
const DEFAUT_SMS = "Bonjour, c’est {artisan} ({entreprise}). Votre {prestation} arrive à échéance le {echeance}. Pour un rendez-vous :";
