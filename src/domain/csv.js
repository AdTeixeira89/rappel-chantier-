import { dateDepuisTexte } from "./dates.js";

// Lecture CSV robuste : séparateur ; , ou tabulation détecté, guillemets, retours à la ligne dans les champs, BOM.
export function lireCSV(texte) {
  const t = String(texte || "").replace(/^\uFEFF/, "");
  const premiere = t.split(/\r?\n/)[0] || "";
  const sep = [";", ",", "\t"].map((s) => [s, premiere.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const lignes = [];
  let ligne = [], champ = "", guill = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (guill) {
      if (ch === '"') { if (t[i + 1] === '"') { champ += '"'; i++; } else guill = false; }
      else champ += ch;
    } else if (ch === '"') guill = true;
    else if (ch === sep) { ligne.push(champ); champ = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      ligne.push(champ); champ = "";
      if (ligne.some((x) => x.trim() !== "")) lignes.push(ligne);
      ligne = [];
    } else champ += ch;
  }
  ligne.push(champ);
  if (ligne.some((x) => x.trim() !== "")) lignes.push(ligne);
  const [entetes = [], ...donnees] = lignes;
  return { separateur: sep, entetes: entetes.map((e) => e.trim()), lignes: donnees };
}

export const CHAMPS_IMPORT = {
  nom: "Nom", tel: "Téléphone", email: "E-mail", adresse: "Adresse", codePostal: "Code postal", commune: "Commune",
  prestation: "Prestation", equipement: "Équipement", derniereIntervention: "Dernier passage", notes: "Notes",
};

const SYNONYMES = {
  nom: ["nom", "client", "nom client", "raison sociale", "nom complet"],
  tel: ["telephone", "tel", "portable", "mobile", "gsm", "phone", "numero"],
  email: ["email", "e-mail", "mail", "courriel"],
  adresse: ["adresse", "rue", "adresse 1", "voie"],
  codePostal: ["code postal", "cp", "postal"],
  commune: ["commune", "ville", "localite"],
  derniereIntervention: ["dernier passage", "derniere intervention", "date intervention", "dernier ramonage", "dernier entretien", "date"],
  prestation: ["prestation", "service", "intervention", "type intervention"],
  equipement: ["equipement", "appareil", "materiel", "type appareil"],
  notes: ["notes", "remarques", "commentaire", "observations"],
};
const sansAccent = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

// Propose une correspondance colonne → champ, modifiable par l'artisan.
export function devinerCorrespondance(entetes) {
  const map = {};
  entetes.forEach((h, i) => {
    const n = sansAccent(h);
    for (const [champ, syn] of Object.entries(SYNONYMES)) {
      if (Object.values(map).includes(champ)) continue;
      if (syn.some((s) => n === s || n.startsWith(s + " ") || n.includes(s))) { map[i] = champ; break; }
    }
  });
  return map;
}

export const normTel = (t) => {
  let d = String(t || "").replace(/[^\d+]/g, "");
  if (d.startsWith("+33")) d = "0" + d.slice(3);
  else if (d.startsWith("0033")) d = "0" + d.slice(4);
  return d.replace(/\D/g, "");
};
const normTexte = (s) => sansAccent(s).replace(/\b(mme|mr|m|mlle|madame|monsieur)\b\.?/g, "").replace(/[^a-z0-9]+/g, " ").trim();
export const cleNomAdresse = (c) => `${normTexte(c.nom)}|${normTexte(c.adresse)}|${normTexte(c.commune)}`;

/**
 * Prépare l'import : chaque ligne devient soit un nouveau client, soit un doublon (avec la raison et le client existant),
 * soit une erreur. Rien n'est écrit ici : l'artisan voit le rapport avant de confirmer, aucun doublon n'est créé en silence.
 */
export function preparerImport({ lignes, correspondance, existants }) {
  const parTel = new Map(), parNom = new Map();
  const indexer = (c, ref) => {
    const t = normTel(c.tel);
    if (t.length >= 9) parTel.set(t, ref);
    if (c.nom && (c.adresse || c.commune)) parNom.set(cleNomAdresse(c), ref);
  };
  existants.forEach((c) => indexer(c, { type: "existant", client: c }));
  const nouveaux = [], doublons = [], erreurs = [];
  lignes.forEach((cols, idx) => {
    const numero = idx + 2; // ligne 1 = entêtes
    const c = {};
    for (const [i, champ] of Object.entries(correspondance)) if (champ) c[champ] = String(cols[i] ?? "").trim();
    if (!c.nom) { erreurs.push({ ligne: numero, raison: "Nom manquant" }); return; }
    if (c.derniereIntervention) {
      const d = dateDepuisTexte(c.derniereIntervention);
      if (!d) { erreurs.push({ ligne: numero, raison: `Date illisible : « ${c.derniereIntervention} »` }); return; }
      c.derniereIntervention = d;
    }
    const t = normTel(c.tel);
    const m = (t.length >= 9 && parTel.get(t)) || ((c.adresse || c.commune) && parNom.get(cleNomAdresse(c)));
    if (m) {
      const raison = t.length >= 9 && parTel.get(t) ? "Même téléphone" : "Même nom et même adresse";
      doublons.push({ ligne: numero, donnees: c, raison, avec: m.type === "existant" ? m.client.nom : `ligne ${m.ligne} du fichier` });
      return;
    }
    nouveaux.push({ ligne: numero, donnees: c });
    indexer(c, { type: "fichier", ligne: numero });
  });
  return { nouveaux, doublons, erreurs };
}
