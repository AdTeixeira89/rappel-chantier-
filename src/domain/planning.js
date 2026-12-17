import { minutes } from "./dates.js";

// Interventions du même jour dont le créneau chevauche celui de `cand`.
export function chevauchements(interventions, cand) {
  if (!cand.date || !cand.heure) return [];
  const d1 = minutes(cand.heure), f1 = d1 + (Number(cand.duree) || 60);
  return interventions.filter((i) => {
    if (i.id === cand.id || i.date !== cand.date || !i.heure || i.etat === "annulee") return false;
    const d2 = minutes(i.heure), f2 = d2 + (Number(i.duree) || 60);
    return d1 < f2 && d2 < f1;
  });
}

// Regroupe par commune, dans l'ordre de la première heure de chaque commune, heures croissantes dans chaque groupe.
export function grouperParCommune(interventions, communeDe) {
  const tri = [...interventions].sort((a, b) => (a.heure || "99").localeCompare(b.heure || "99"));
  const groupes = new Map();
  for (const i of tri) {
    const c = (communeDe(i) || "Sans commune").trim();
    const cle = c.toLowerCase();
    if (!groupes.has(cle)) groupes.set(cle, { commune: c, items: [] });
    groupes.get(cle).items.push(i);
  }
  return [...groupes.values()];
}
