// Données de démonstration clairement fictives (noms génériques, numéros en 06 00…, e-mails en @exemple.invalid).
import { S, lot, nouvelId, tracer, profil, idsDe } from "./store.js";
import { addDays, addMonths, today, pad } from "./domain/dates.js";
import { metier } from "./domain/metiers.js";

export function chargerDemo() {
  const t = today(), il_y_a_un_an = addMonths(t, -12);
  const m = metier(S.profil?.metier);
  const ops = [];
  const clients = [
    ["Mme Exemple Fabre", "4 impasse des Oliviers", "82710", "Bressols", 0, "Portail : code 1234"],
    ["M. Exemple Roche", "28 avenue de Toulouse", "82000", "Montauban", -3, ""],
    ["Mme Exemple Vidal", "Chemin de la Plaine", "82370", "Labastide-Saint-Pierre", -7, "Chien dans le jardin"],
    ["M. Exemple Perrin", "Route de Monclar", "82230", "Saint-Étienne-de-Tulmont", -10, "Se garer devant le garage"],
    ["M. Exemple Lacombe", "12 rue des Tilleuls", "82710", "Bressols", 2, ""],
    ["Mme Exemple Castagné", "3 rue du Moulin", "82700", "Montech", -18, ""],
    ["M. Exemple Blanc", "17 boulevard Herriot", "82000", "Montauban", -6, "Préfère le matin"],
    ["M. Exemple Olivier", "9 allée des Pins", "82710", "Bressols", 5, ""],
    ["Mme Exemple Serra", "Lieu-dit Le Bourg", "82370", "Labastide-Saint-Pierre", 9, ""],
  ];
  const ids = clients.map(([nom, adresse, codePostal, commune, decal, notes], k) => {
    const id = nouvelId("clients"), eqId = nouvelId("equipements");
    const derniere = addDays(il_y_a_un_an, decal);
    ops.push({ col: "clients", id, data: { nom, tel: `06 00 00 00 ${pad(10 + k)}`, email: `client${k + 1}@exemple.invalid`, adresse, codePostal, commune, notesAcces: notes, demo: true } });
    ops.push({ col: "equipements", id: eqId, data: {
      clientId: id, type: m.equipements[k % m.equipements.length], prestation: m.prestations[k % m.prestations.length], marque: "", modele: "", annee: "",
      emplacement: "Salon", periodicite: m.periodicite, derniereIntervention: derniere, prochaineEcheance: addMonths(derniere, m.periodicite), demo: true } });
    return { id, eqId, prestation: m.prestations[k % m.prestations.length] };
  });
  const rdv = (k, date, heure, o = {}) => ops.push({ col: "interventions", data: {
    clientId: ids[k].id, equipementId: ids[k].eqId, prestation: ids[k].prestation, date, heure, duree: 60, etat: "prevue",
    montant: [75, 95, 110, 105, 95][k % 5], facturation: "a_facturer", demo: true, ...o } });
  rdv(0, t, "08:00"); rdv(1, t, "09:30"); rdv(2, t, "11:00"); rdv(3, t, "14:00");
  rdv(4, addDays(t, 1), "09:00");
  // Historique pour le suivi : interventions faites les mois précédents.
  for (let mo = 3; mo >= 0; mo--) for (let k = 0; k < 4; k++) {
    const d = addMonths(t, -mo).slice(0, 8) + pad(2 + k * 2);
    if (d >= t) continue;
    rdv((k + mo) % 5, d, "10:00", { etat: "faite", facturation: mo > 0 ? "paye" : (k % 2 ? "facture" : "a_facturer"), paiement: "CB" });
  }
  lot(ops);
  if (!S.profil?.nom) profil({ nom: "Prénom Exemple", entreprise: "Entreprise Exemple", zone: "Montauban et alentours" });
  profil({ demo: true });
  tracer("demo_chargee", { nb: ops.length });
}

// Efface toutes les données marquées démo, y compris celles des écrans non affichés.
export async function effacerDemo() {
  const ops = [];
  for (const col of ["interventions", "equipements", "clients", "rappels"]) {
    for (const x of S[col]) if (x.demo) ops.push({ col, id: x.id, supprimer: true });
  }
  lot(ops);
  profil({ demo: false });
  tracer("demo_effacee", { nb: ops.length });
}
export { idsDe };
