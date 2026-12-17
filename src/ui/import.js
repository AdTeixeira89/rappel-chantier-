import { S, lot, nouvelId, tracer } from "../store.js";
import { esc, ic, pl, toast } from "./kit.js";
import { M } from "./donnees.js";
import { lireCSV, devinerCorrespondance, preparerImport, CHAMPS_IMPORT } from "../domain/csv.js";
import { prochaineEcheance } from "../domain/echeances.js";

// Import CSV : fichier → aperçu et correspondance des colonnes → rapport (nouveaux, doublons, erreurs) → import confirmé.
let etat = null;

export function vueImport(z) {
  etat = null;
  z.innerHTML = `<section>
    <a class="lien" href="#clients" style="display:inline-flex;align-items:center;gap:4px;text-decoration:none">${ic("chevl")}Clients</a>
    <h1 class="titre">Importer des clients</h1>
    <p class="sous">Fichier CSV exporté d’un tableur ou d’un ancien logiciel. Rien n’est enregistré avant votre confirmation, et aucun doublon n’est créé sans votre accord.</p>
    <label class="btn p g" style="position:relative">${ic("file")}Choisir le fichier CSV<input type="file" accept=".csv,text/csv,text/plain" id="imp-f" style="position:absolute;opacity:0;width:1px;height:1px"></label>
    <p class="sous" style="margin-top:10px">Colonnes reconnues : nom, téléphone, e-mail, adresse, code postal, commune, prestation, équipement, date du dernier passage (15/12/2025 ou 2025-12-15), notes.</p>
    <div id="imp-z"></div></section>`;
  z.querySelector("#imp-f").addEventListener("change", async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    let texte = await f.text();
    // Fichiers Excel enregistrés en Windows-1252 : on relit si des caractères illisibles apparaissent.
    if (texte.includes("\uFFFD")) texte = new TextDecoder("windows-1252").decode(await f.arrayBuffer());
    const csv = lireCSV(texte);
    if (!csv.entetes.length || !csv.lignes.length) { z.querySelector("#imp-z").innerHTML = `<div class="bandeau err">Le fichier est vide ou illisible. Vérifiez qu’il s’agit bien d’un CSV avec une ligne d’entêtes.</div>`; return; }
    etat = { nomFichier: f.name, ...csv, correspondance: devinerCorrespondance(csv.entetes), forcer: new Set() };
    correspondance(z);
  });
}

function correspondance(z) {
  const { entetes, lignes, correspondance: map } = etat;
  z.querySelector("#imp-z").innerHTML = `<div class="section-t"><h2>Correspondance des colonnes</h2><span>${esc(etat.nomFichier)} · ${pl(lignes.length, "ligne")}</span></div>
    <div class="carte"><div class="form">${entetes.map((h, i) => `<label>${esc(h || "Colonne " + (i + 1))}<select class="champ" data-col="${i}"><option value="">Ne pas importer</option>${Object.entries(CHAMPS_IMPORT).map(([k, t]) => `<option value="${k}"${map[i] === k ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`).join("")}</div></div>
    <div class="section-t"><h2>Aperçu</h2><span>5 premières lignes</span></div>
    <div class="carte scroll"><table class="apercu"><thead><tr>${entetes.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${lignes.slice(0, 5).map((l) => `<tr>${entetes.map((_, i) => `<td>${esc(l[i] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <button class="btn p g" id="imp-verif">${ic("search")}Vérifier les doublons</button>`;
  z.querySelectorAll("[data-col]").forEach((s) => s.addEventListener("change", () => { etat.correspondance[s.dataset.col] = s.value; }));
  z.querySelector("#imp-verif").addEventListener("click", () => {
    if (!Object.values(etat.correspondance).includes("nom")) return toast("Indiquez quelle colonne contient le nom.", true);
    etat.rapport = preparerImport({ lignes: etat.lignes, correspondance: etat.correspondance, existants: S.clients });
    rapport(z);
  });
}

function rapport(z) {
  const r = etat.rapport;
  z.querySelector("#imp-z").innerHTML = `<div class="section-t"><h2>Rapport avant import</h2></div>
    <div class="kpis"><div class="kpi bien"><div class="n">${r.nouveaux.length}</div><div class="l">${r.nouveaux.length > 1 ? "nouveaux clients" : "nouveau client"}</div></div>
      <div class="kpi alerte"><div class="n">${r.doublons.length}</div><div class="l">${r.doublons.length > 1 ? "doublons détectés" : "doublon détecté"}</div></div>
      <div class="kpi"><div class="n">${r.erreurs.length}</div><div class="l">${r.erreurs.length > 1 ? "lignes en erreur" : "ligne en erreur"}</div></div></div>
    ${r.doublons.length ? `<div class="section-t"><h2>Doublons</h2><span>ignorés sauf si vous cochez</span></div><div class="taches">${r.doublons.map((d, k) => `<button class="tache" data-d="${k}" aria-pressed="${etat.forcer.has(k)}"><span class="case">${ic("check")}</span><span>Ligne ${d.ligne} · <b>${esc(d.donnees.nom)}</b><br><span class="detail">${esc(d.raison)} que ${esc(d.avec)} — cocher pour créer quand même</span></span></button>`).join("")}</div>` : ""}
    ${r.erreurs.length ? `<div class="section-t"><h2>Erreurs</h2><span>non importées</span></div><div class="carte"><ul class="histo">${r.erreurs.map((e) => `<li>Ligne ${e.ligne} : ${esc(e.raison)}</li>`).join("")}</ul></div>` : ""}
    <div class="pile" style="margin-top:14px"><button class="btn p g" id="imp-go"${r.nouveaux.length + etat.forcer.size ? "" : " disabled"}>${ic("check")}Importer ${pl(r.nouveaux.length + etat.forcer.size, "client")}</button>
    <button class="btn g" id="imp-retour">Revoir la correspondance</button></div>`;
  z.querySelectorAll("[data-d]").forEach((b) => b.addEventListener("click", () => { const k = Number(b.dataset.d); etat.forcer.has(k) ? etat.forcer.delete(k) : etat.forcer.add(k); rapport(z); }));
  z.querySelector("#imp-retour").addEventListener("click", () => correspondance(z));
  z.querySelector("#imp-go").addEventListener("click", () => importer(z));
}

function importer(z) {
  const r = etat.rapport, m = M();
  const lignes = [...r.nouveaux, ...r.doublons.filter((_, k) => etat.forcer.has(k))];
  const ops = [];
  for (const { donnees: d } of lignes) {
    const id = nouvelId("clients");
    ops.push({ col: "clients", id, data: { nom: d.nom, tel: d.tel || "", email: d.email || "", adresse: d.adresse || "", codePostal: d.codePostal || "", commune: d.commune || "", notes: d.notes || "", importe: etat.nomFichier } });
    if (d.prestation || d.equipement || d.derniereIntervention) {
      ops.push({ col: "equipements", data: { clientId: id, type: d.equipement || m.equipements[0], prestation: d.prestation || m.prestations[0], periodicite: m.periodicite,
        derniereIntervention: d.derniereIntervention || "", prochaineEcheance: prochaineEcheance(d.derniereIntervention, m.periodicite) } });
    }
  }
  lot(ops);
  tracer("import_csv", { fichier: etat.nomFichier, crees: lignes.length, doublonsIgnores: r.doublons.length - etat.forcer.size, erreurs: r.erreurs.length });
  z.querySelector("#imp-z").innerHTML = `<div class="carte centre"><span class="rond-ok">${ic("check")}</span><h2 style="font-family:'Barlow Condensed';text-transform:uppercase">Import terminé</h2>
    <p class="sous">${pl(lignes.length, "client créé", "clients créés")} · ${pl(r.doublons.length - etat.forcer.size, "doublon ignoré", "doublons ignorés")} · ${pl(r.erreurs.length, "ligne en erreur", "lignes en erreur")}.</p>
    <a class="btn p g" href="#clients">Voir mes clients</a></div>`;
  toast("Import terminé.");
}
