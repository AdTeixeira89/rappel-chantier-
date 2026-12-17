import { addDays } from "./dates.js";
import { clientsARappeler } from "./echeances.js";

// Identifiant déterministe : un seul rappel possible par équipement, par échéance et par canal.
// Utilisé comme identifiant de document Firestore, ce qui rend le doublon impossible même en cas de double clic
// ou de deux exécutions simultanées de la fonction d'envoi.
export const rappelId = (equipementId, echeance, canal) => `${equipementId}__${echeance}__${canal}`;

/**
 * Rappels automatiques programmés : candidats dont la date d'envoi (échéance - avance) est atteinte,
 * avec un moyen de contact pour le canal, non exclus par l'artisan, jamais envoyés pour cette échéance.
 */
export function rappelsProgrammes({ clients, equipements, interventions, rappels, jour, reglages }) {
  const avance = Number(reglages?.avanceJours ?? 30);
  const canaux = [];
  if (reglages?.email !== false) canaux.push("email");
  if (reglages?.sms) canaux.push("sms");
  // Un envoi en échec peut être retenté ; tout autre état ferme la boucle pour cette échéance.
  const dejaFaits = new Set(rappels.filter((r) => r.etat !== "annule" && r.etat !== "echec").map((r) => r.id));
  const sortie = [];
  for (const l of clientsARappeler({ clients, equipements, interventions, jour, delai: avance })) {
    const dateEnvoi = addDays(l.echeance, -avance);
    if (dateEnvoi > jour) continue;
    if (l.client.exclusRappelAuto || (l.equipement.exclusions || []).includes(l.echeance)) continue;
    for (const canal of canaux) {
      if (canal === "email" && !l.client.email) continue;
      if (canal === "sms" && (!l.client.tel || l.client.telInvalide)) continue;
      const id = rappelId(l.equipement.id, l.echeance, canal);
      if (dejaFaits.has(id)) continue;
      sortie.push({ id, canal, clientId: l.client.id, equipementId: l.equipement.id, echeance: l.echeance, client: l.client, equipement: l.equipement });
    }
  }
  return sortie;
}

// Remplit un modèle de message : {artisan}, {entreprise}, {client}, {prestation}, {echeance}, {date}, {heure}, {lien}.
export const remplir = (tpl, v) => String(tpl || "").replace(/\{(\w+)\}/g, (m, k) => (v[k] ?? m));
