import { addMonths, diffDays } from "./dates.js";

// Prochaine échéance d'un équipement après une intervention faite le `date`.
export function prochaineEcheance(date, periodiciteMois) {
  const p = Number(periodiciteMois);
  if (!date || !p || p <= 0) return "";
  return addMonths(date, p);
}

// Échéance connue d'un équipement : celle enregistrée, sinon calculée depuis la dernière intervention.
export function echeanceEquipement(e) {
  return e.prochaineEcheance || prochaineEcheance(e.derniereIntervention, e.periodicite);
}

// Une intervention à venir ou en cours couvre l'équipement (rendez-vous pris).
export function rdvPrisPour(e, interventions) {
  return interventions.find((i) =>
    (i.etat === "prevue" || i.etat === "en_cours") &&
    i.clientId === e.clientId &&
    (!i.equipementId || i.equipementId === e.id));
}

export function statutEquipement(e, jour, delai, interventions = []) {
  if (rdvPrisPour(e, interventions)) return "rdv";
  const ech = echeanceEquipement(e);
  if (!ech) return "inconnu";
  const j = diffDays(jour, ech);
  if (j < 0) return "retard";
  if (j <= delai) return "bientot";
  return "a_jour";
}

const RANG = { retard: 0, bientot: 1, rdv: 2, a_jour: 3, inconnu: 4 };
export function statutClient(clientId, equipements, jour, delai, interventions = []) {
  const s = equipements.filter((e) => e.clientId === clientId).map((e) => statutEquipement(e, jour, delai, interventions));
  if (!s.length) return "inconnu";
  return s.sort((a, b) => RANG[a] - RANG[b])[0];
}

/**
 * Liste des clients à rappeler : une ligne par équipement dont l'échéance est dépassée
 * ou tombe dans les `delai` prochains jours, sans rendez-vous pris, sans report en cours,
 * sans refus pour cette échéance. Triée : retards d'abord (le plus ancien en premier), puis échéances proches.
 */
export function clientsARappeler({ clients, equipements, interventions = [], jour, delai = 30 }) {
  const parId = new Map(clients.map((c) => [c.id, c]));
  const lignes = [];
  for (const e of equipements) {
    const c = parId.get(e.clientId);
    if (!c || c.archive) continue;
    const ech = echeanceEquipement(e);
    if (!ech) continue;
    const jours = diffDays(jour, ech);
    if (jours > delai) continue;
    if (e.reportAu && e.reportAu > jour) continue;
    if (e.refusEcheance && e.refusEcheance === ech) continue;
    if (rdvPrisPour(e, interventions)) continue;
    lignes.push({ client: c, equipement: e, echeance: ech, jours, statut: jours < 0 ? "retard" : "bientot" });
  }
  return lignes.sort((a, b) => a.jours - b.jours || a.client.nom.localeCompare(b.client.nom, "fr"));
}

// Mise à jour proposée de l'équipement quand une intervention est validée (modifiable avant enregistrement).
export function majApresIntervention(equipement, dateIntervention, periodiciteParDefaut) {
  const periodicite = Number(equipement.periodicite) || Number(periodiciteParDefaut) || 12;
  return {
    periodicite,
    derniereIntervention: dateIntervention,
    prochaineEcheance: prochaineEcheance(dateIntervention, periodicite),
    reportAu: "",
    refusEcheance: "",
  };
}
