// Facturation volontairement minimale : a_facturer → facture → paye. Aucune TVA, aucune comptabilité.
export const ETATS_FACTURATION = { a_facturer: "À facturer", facture: "Facturé", paye: "Payé" };

export const montant = (i) => Math.round((Number(i.montant) || 0) * 100) / 100;

export function totauxMois(interventions, mois) {
  const faites = interventions.filter((i) => i.etat === "faite" && String(i.date).startsWith(mois));
  const somme = (l) => Math.round(l.reduce((s, i) => s + montant(i), 0) * 100) / 100;
  return {
    realisees: faites.length,
    montantRealise: somme(faites),
    facture: somme(faites.filter((i) => i.facturation === "facture" || i.facturation === "paye")),
    encaisse: somme(faites.filter((i) => i.facturation === "paye")),
    resteAFacturer: somme(faites.filter((i) => !i.facturation || i.facturation === "a_facturer")),
  };
}

// Filtre de l'écran Suivi : fait (toutes les interventions faites), a_facturer, paye.
export function filtrer(interventions, vue, mois) {
  const faites = interventions.filter((i) => i.etat === "faite" && (!mois || String(i.date).startsWith(mois)));
  if (vue === "a_facturer") return faites.filter((i) => !i.facturation || i.facturation === "a_facturer" || i.facturation === "facture");
  if (vue === "paye") return faites.filter((i) => i.facturation === "paye");
  return faites;
}

export const etapeSuivante = (f) => (!f || f === "a_facturer" ? "facture" : f === "facture" ? "paye" : "paye");

// Export CSV (séparateur ; pour Excel en français, BOM UTF-8).
export function exportCSV(interventions, clientDe) {
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lignes = [["Date", "Client", "Commune", "Prestation", "Montant", "État"].map(q).join(";")];
  for (const i of [...interventions].sort((a, b) => a.date.localeCompare(b.date))) {
    const c = clientDe(i.clientId) || {};
    lignes.push([i.date, c.nom, c.commune, i.prestation, montant(i).toFixed(2).replace(".", ","), ETATS_FACTURATION[i.facturation || "a_facturer"]].map(q).join(";"));
  }
  return "\uFEFF" + lignes.join("\r\n");
}
