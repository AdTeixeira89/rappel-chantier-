import { S, enregistrer, modifier, supprimer, nouvelId } from "../store.js";
import { esc, ic, eur, pl, initiales, telHref, smsHref, itineraire, adresseComplete, feuille, fermer, toast, confirmer, nombre } from "./kit.js";
import { M, clientDe, equipementsDe, interventionsDe, statutDe, LIBELLE_STATUT, echeanceEquipement, artisanNom } from "./donnees.js";
import { LIBELLES_CHAMPS } from "../domain/metiers.js";
import { prochaineEcheance } from "../domain/echeances.js";
import { ETATS_FACTURATION } from "../domain/suivi.js";
import { today, fLong, fCourt, fHeure, fDate } from "../domain/dates.js";
import { normTel, cleNomAdresse } from "../domain/csv.js";
import { formIntervention } from "./intervention-form.js";

let filtre = "tous", commune = "", recherche = "";

export function vueClients(z, _id, { changement }) {
  const tous = [...S.clients].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const communes = [...new Set(tous.map((c) => (c.commune || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
  if (changement || !z.querySelector("#cl-liste")) {
    z.innerHTML = `<section>
      <div style="display:flex;align-items:flex-start;gap:10px"><div style="flex:1"><h1 class="titre">Clients</h1><p class="sous" id="cl-compte"></p></div>
        <button class="btn p s" data-nouveau>${ic("plus")}Client</button></div>
      <div class="recherche">${ic("search")}<input class="champ" type="search" id="cl-q" placeholder="Nom, commune, téléphone, équipement…" aria-label="Rechercher un client" autocomplete="off" value="${esc(recherche)}"></div>
      <div class="onglets" role="group" aria-label="Filtrer">${[["tous", "Tous"], ["rappeler", "À rappeler"], ["retard", "En retard"], ["rdv", "Rendez-vous pris"]].map(([v, t]) => `<button class="btn" data-f="${v}" aria-pressed="${filtre === v}">${t}</button>`).join("")}</div>
      <select class="champ" id="cl-commune" aria-label="Filtrer par commune" style="margin-bottom:12px"></select>
      <div id="cl-liste"></div>
      <div class="actions"><a class="btn l" href="#import">${ic("file")}Importer des clients depuis un fichier CSV</a></div>
    </section>`;
    z.querySelector("#cl-q").addEventListener("input", (e) => { recherche = e.target.value; liste(z); });
    z.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => {
      filtre = b.dataset.f; z.querySelectorAll("[data-f]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.f === filtre)); liste(z);
    }));
    z.querySelector("#cl-commune").addEventListener("change", (e) => { commune = e.target.value; liste(z); });
    z.querySelector("[data-nouveau]").addEventListener("click", () => formClient());
  }
  z.querySelector("#cl-commune").innerHTML = `<option value="">Toutes les communes</option>` + communes.map((c) => `<option${c === commune ? " selected" : ""}>${esc(c)}</option>`).join("");
  z.querySelector("#cl-compte").textContent = pl(tous.length, "client suivi", "clients suivis");
  liste(z);
}

function liste(z) {
  const q = recherche.trim().toLowerCase();
  const l = [...S.clients].sort((a, b) => a.nom.localeCompare(b.nom, "fr")).filter((c) => {
    if (commune && (c.commune || "").trim() !== commune) return false;
    const st = statutDe(c.id);
    if (filtre === "rappeler" && !["retard", "bientot"].includes(st)) return false;
    if (filtre === "retard" && st !== "retard") return false;
    if (filtre === "rdv" && st !== "rdv") return false;
    if (!q) return true;
    const eqs = equipementsDe(c.id).map((e) => [e.type, e.marque, e.modele, e.prestation].join(" ")).join(" ");
    return [c.nom, c.commune, c.adresse, c.tel, normTel(c.tel), c.email, eqs].join(" ").toLowerCase().includes(q);
  });
  const el = z.querySelector("#cl-liste");
  if (!S.clients.length) { el.innerHTML = `<div class="vide">${ic("users")}<b>Aucun client</b>Ajoutez un client en moins d’une minute, ou importez votre fichier existant.</div>`; return; }
  if (!l.length) { el.innerHTML = `<div class="vide">${ic("search")}<b>Aucun client trouvé</b>Essayez un autre nom, une autre commune ou un autre filtre.</div>`; return; }
  el.innerHTML = l.map((c) => {
    const st = statutDe(c.id);
    const eq = equipementsDe(c.id)[0];
    return `<a class="client-l" href="#client/${esc(c.id)}"><span class="avatar">${esc(initiales(c.nom))}</span>
      <span class="infos"><b>${esc(c.nom)}</b><span>${esc([c.commune, eq?.prestation || eq?.type].filter(Boolean).join(" · ") || "—")}</span>
      <span class="tag ${st}" style="margin-top:5px">${esc(LIBELLE_STATUT[st])}</span></span>${ic("chev")}</a>`;
  }).join("");
}

export function vueFicheClient(z, id) {
  const c = clientDe(id);
  if (!c) { z.innerHTML = `<div class="vide">${ic("users")}<b>Client introuvable</b>Il a peut-être été supprimé.<div class="actions"><a class="btn" href="#clients">Retour aux clients</a></div></div>`; return; }
  const adr = adresseComplete(c), m = M();
  const eqs = equipementsDe(id);
  const hist = interventionsDe(id).sort((a, b) => (b.date + (b.heure || "")).localeCompare(a.date + (a.heure || "")));
  const rappels = S.rappels.filter((r) => r.clientId === id).sort((a, b) => String(b.le).localeCompare(String(a.le)));
  const st = statutDe(id);
  z.innerHTML = `<section>
    <a class="lien" href="#clients" style="display:inline-flex;align-items:center;gap:4px;text-decoration:none">${ic("chevl")}Clients</a>
    <h1 class="titre">${esc(c.nom)}</h1>
    <p class="sous"><span class="tag ${st}">${esc(LIBELLE_STATUT[st])}</span></p>
    <div class="carte">
      ${c.tel ? `<p class="coord">${ic("phone")}<a href="${esc(telHref(c.tel))}">${esc(c.tel)}</a>${c.telInvalide ? ` <span class="tag retard">Numéro signalé invalide</span>` : ""}</p>` : ""}
      ${c.email ? `<p class="coord">${ic("send")}<span>${esc(c.email)}</span></p>` : ""}
      ${adr ? `<p class="coord">${ic("pin")}<span>${esc(adr)}</span></p>` : ""}
      ${[c.notesAcces && "Accès : " + c.notesAcces, c.codePortail && "Code portail : " + c.codePortail, c.chien && "Chien : " + c.chien, c.stationnement && "Stationnement : " + c.stationnement, c.horaires && "Horaires : " + c.horaires].filter(Boolean).map((t) => `<p class="remarque">${esc(t)}</p>`).join("")}
      <div class="actions grille">
        ${c.tel ? `<a class="btn s f" href="${esc(telHref(c.tel))}">${ic("phone")}Appeler</a><a class="btn s f" href="${esc(smsHref(c.tel, `Bonjour, c’est ${artisanNom()}. `))}">${ic("msg")}SMS</a>` : ""}
        ${adr ? `<a class="btn s f" href="${esc(itineraire(adr))}" target="_blank" rel="noopener">${ic("route")}Itinéraire</a>` : ""}
        <button class="btn s p f" data-planifier>${ic("cal")}Planifier</button>
        <button class="btn s f" data-modifier>${ic("pen")}Modifier</button>
      </div>
    </div>

    <div class="section-t"><h2>Équipements</h2><button class="btn s" data-eq-nouveau>${ic("plus")}Ajouter</button></div>
    ${eqs.length ? eqs.map((e) => {
      const ech = echeanceEquipement(e);
      return `<button class="carte" data-eq="${esc(e.id)}" style="width:100%;text-align:left;display:block">
        <div class="ligne1"><span class="nom">${esc(e.type || "Équipement")}</span>${ech ? `<span class="prix" style="font-weight:700;color:var(--muted)">Échéance ${esc(fCourt(ech))}</span>` : ""}</div>
        <p class="detail">${esc([e.prestation, e.marque, e.modele, e.annee, e.emplacement].filter(Boolean).join(" · ") || "—")}<br>
        Dernière intervention : ${esc(fLong(e.derniereIntervention))} · tous les ${esc(e.periodicite || m.periodicite)} mois
        ${e.reportAu ? `<br>Rappel reporté au ${esc(fLong(e.reportAu))} (${esc(e.reportRaison || "")})` : ""}</p>
        ${e.photo ? `<p class="detail">${ic("camera")} Photo enregistrée</p>` : ""}</button>`;
    }).join("") : `<p class="sous">Aucun équipement. Ajoutez-en un pour calculer les échéances.</p>`}

    <div class="section-t"><h2>Historique</h2><span>${pl(hist.length, "intervention")}</span></div>
    ${hist.length ? `<div class="carte"><ul class="histo">${hist.map((i) => `<li><div class="l1"><span class="d">${esc(fCourt(i.date))}</span><span>${esc(i.prestation || "Intervention")}</span><span class="m">${esc(eur(i.montant))}</span></div>
      <div class="l1" style="margin-top:4px">${i.etat === "faite" ? `<span class="tag ${i.facturation || "a_facturer"}">${esc(ETATS_FACTURATION[i.facturation || "a_facturer"])}</span><a class="lien" href="#bon/${esc(i.id)}" style="min-height:32px;padding:0">Bon signé</a>` : i.etat === "annulee" ? `<span class="tag">Annulée</span>` : `<span class="tag rdv">Prévue ${esc(fHeure(i.heure))}</span><a class="lien" href="#bon/${esc(i.id)}" style="min-height:32px;padding:0">Ouvrir</a>`}
      ${(i.photos || []).length ? `<span class="detail">${ic("camera")} ${i.photos.length}</span>` : ""}</div>
      ${i.compteRendu ? `<p class="detail">${esc(i.compteRendu)}</p>` : ""}</li>`).join("")}</ul></div>` : `<p class="sous">Aucune intervention enregistrée.</p>`}

    ${rappels.length ? `<div class="section-t"><h2>Rappels et appels</h2></div><div class="carte"><ul class="histo">${rappels.slice(0, 15).map((r) => `<li><div class="l1"><span class="d">${esc(fCourt(r.le))}</span><span>${esc({ email: "E-mail automatique", sms: "SMS automatique", sms_manuel: "SMS envoyé", appel: "Appel", report: "Report" }[r.canal] || r.canal)}</span><span class="m" style="font-weight:600">${esc({ rdv_pris: "Rendez-vous pris", plus_tard: "À rappeler", refus: "Refus", numero_invalide: "Numéro invalide", confirme: "A demandé un rendez-vous" }[r.reponse] || r.reponse || r.etat || "")}</span></div></li>`).join("")}</ul></div>` : ""}
    ${c.notes ? `<div class="section-t"><h2>Notes</h2></div><div class="carte">${esc(c.notes)}</div>` : ""}
  </section>`;
  z.querySelector("[data-planifier]").addEventListener("click", () => formIntervention({ clientId: id, source: st === "retard" || st === "bientot" ? "rappel" : "" }));
  z.querySelector("[data-modifier]").addEventListener("click", () => formClient(id));
  z.querySelector("[data-eq-nouveau]").addEventListener("click", () => formEquipement({ clientId: id }));
  z.querySelectorAll("[data-eq]").forEach((b) => b.addEventListener("click", () => formEquipement({ id: b.dataset.eq })));
}

// Ajout rapide : nom, téléphone, commune et prestation suffisent. Le reste est dans « Plus de détails ».
export function formClient(id) {
  const c = id ? clientDe(id) : {};
  const m = M();
  const f = feuille(`<h2>${id ? "Modifier le client" : "Nouveau client"}</h2>
    <p class="sous">${id ? "" : "Nom, téléphone, commune et prestation suffisent. Le reste peut attendre."}</p>
    <form class="form" id="f-cl" novalidate>
      <label>Nom<input class="champ" id="c-nom" required autocomplete="off" value="${esc(c.nom)}" placeholder="Mme Fabre"></label>
      <label>Téléphone<input class="champ" id="c-tel" type="tel" inputmode="tel" value="${esc(c.tel)}" placeholder="06 12 34 56 78"></label>
      <label>Commune<input class="champ" id="c-commune" value="${esc(c.commune)}" autocomplete="off"></label>
      ${id ? "" : `<label>Prestation<input class="champ" id="c-presta" list="dl-p" autocomplete="off" value="${esc(m.prestations[0])}"></label>
        <datalist id="dl-p">${m.prestations.map((p) => `<option value="${esc(p)}">`).join("")}</datalist>
        <label>Dernier passage (si connu)<input class="champ" id="c-dernier" type="date" max="${today()}"></label>`}
      <details class="plus"${id ? " open" : ""}><summary>Plus de détails</summary><div class="form">
        <label>E-mail<input class="champ" id="c-email" type="email" inputmode="email" value="${esc(c.email)}"></label>
        <label>Adresse<input class="champ" id="c-adresse" value="${esc(c.adresse)}" autocomplete="off"></label>
        <label>Code postal<input class="champ" id="c-cp" inputmode="numeric" value="${esc(c.codePostal)}"></label>
        <label>Notes d’accès<input class="champ" id="c-acces" value="${esc(c.notesAcces)}"></label>
        <div class="deux"><label>Code portail<input class="champ" id="c-portail" value="${esc(c.codePortail)}"></label><label>Chien<input class="champ" id="c-chien" value="${esc(c.chien)}" placeholder="Oui, gentil"></label></div>
        <label>Stationnement<input class="champ" id="c-stat" value="${esc(c.stationnement)}"></label>
        <label>Préférences d’horaire<input class="champ" id="c-hor" value="${esc(c.horaires)}" placeholder="Plutôt le matin"></label>
        <label>Notes<textarea class="champ" id="c-notes">${esc(c.notes)}</textarea></label>
        <div class="reglage"><div class="txt"><b>Exclure des rappels automatiques</b><span>Aucun e-mail ni SMS automatique pour ce client</span></div><button type="button" class="inter" role="switch" id="c-excl" aria-checked="${!!c.exclusRappelAuto}" aria-label="Exclure des rappels automatiques"></button></div>
      </div></details>
      <div id="c-alerte"></div>
      <button class="btn p g" type="submit">${ic("check")}Enregistrer</button>
      ${id ? `<button class="btn l danger" type="button" id="c-suppr">Supprimer ce client</button>` : ""}
    </form>`);
  const v = (s) => f.querySelector(s)?.value.trim() ?? "";
  f.querySelector("#c-excl").addEventListener("click", (e) => e.currentTarget.setAttribute("aria-checked", e.currentTarget.getAttribute("aria-checked") !== "true"));
  f.querySelector("#c-suppr")?.addEventListener("click", async () => {
    const n = interventionsDe(id).length;
    if (!(await confirmer({ titre: `Supprimer ${c.nom} ?`, texte: `Le client, ses équipements et ${pl(n, "intervention")} seront supprimés définitivement. Exportez vos données avant si besoin.`, ok: "Supprimer définitivement", danger: true }))) return;
    equipementsDe(id).forEach((e) => supprimer("equipements", e.id));
    interventionsDe(id).forEach((i) => supprimer("interventions", i.id));
    supprimer("clients", id, { journal: "client_supprime" });
    location.hash = "clients"; toast(`${c.nom} supprimé.`);
  });
  f.querySelector("#f-cl").addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = {
      nom: v("#c-nom"), tel: v("#c-tel"), commune: v("#c-commune"), email: v("#c-email"), adresse: v("#c-adresse"), codePostal: v("#c-cp"),
      notesAcces: v("#c-acces"), codePortail: v("#c-portail"), chien: v("#c-chien"), stationnement: v("#c-stat"), horaires: v("#c-hor"), notes: v("#c-notes"),
      exclusRappelAuto: f.querySelector("#c-excl").getAttribute("aria-checked") === "true",
    };
    if (!d.nom) return toast("Le nom est obligatoire.", true);
    if (c.tel !== d.tel) d.telInvalide = false;
    // Doublon possible : même téléphone, ou même nom + adresse.
    const t = normTel(d.tel);
    const doublon = S.clients.find((x) => x.id !== id && ((t.length >= 9 && normTel(x.tel) === t) || ((d.adresse || d.commune) && cleNomAdresse(x) === cleNomAdresse(d))));
    if (doublon && !(await confirmer({ titre: "Client peut-être déjà enregistré", texte: `${doublon.nom} a ${t && normTel(doublon.tel) === t ? "le même téléphone" : "le même nom et la même adresse"}. Enregistrer quand même ?`, ok: "Enregistrer quand même" }))) return formClient(id);
    if (id) { modifier("clients", id, d, { journal: "client_modifie" }); fermer(); toast("Fiche mise à jour."); return; }
    const cid = enregistrer("clients", d, { journal: "client_cree" });
    const presta = v("#c-presta"), dernier = f.querySelector("#c-dernier").value;
    if (presta || dernier) {
      const type = m.equipements.find((x) => presta.toLowerCase().includes(x.toLowerCase().split(" ")[0])) || m.equipements[0];
      enregistrer("equipements", { clientId: cid, type, prestation: presta, periodicite: m.periodicite, derniereIntervention: dernier, prochaineEcheance: prochaineEcheance(dernier, m.periodicite) });
    }
    fermer(); toast(`${d.nom} ajouté.`); location.hash = "client/" + cid;
  });
}

export function formEquipement({ id, clientId }) {
  const e = id ? S.equipements.find((x) => x.id === id) : { clientId, periodicite: M().periodicite };
  const m = M();
  const champs = m.champs.filter((k) => k !== "type");
  const f = feuille(`<h2>${id ? "Équipement" : "Nouvel équipement"}</h2><p class="sous">${esc(clientDe(e.clientId)?.nom || "")}</p>
    <form class="form" id="f-eq" novalidate>
      <label>Type<input class="champ" id="e-type" list="dl-t" value="${esc(e.type)}" autocomplete="off"></label>
      <datalist id="dl-t">${m.equipements.map((t) => `<option value="${esc(t)}">`).join("")}</datalist>
      <label>Prestation<input class="champ" id="e-presta" list="dl-p2" value="${esc(e.prestation || m.prestations[0])}" autocomplete="off"></label>
      <datalist id="dl-p2">${m.prestations.map((p) => `<option value="${esc(p)}">`).join("")}</datalist>
      <div class="deux">${champs.map((k) => `<label>${esc(LIBELLES_CHAMPS[k] || k)}<input class="champ" data-k="${k}" value="${esc(e[k] ?? e.details?.[k] ?? "")}" ${k === "annee" ? 'inputmode="numeric"' : ""}></label>`).join("")}</div>
      <div class="deux"><label>Périodicité (mois)<input class="champ" id="e-per" type="number" inputmode="numeric" min="1" max="60" value="${esc(e.periodicite || m.periodicite)}"></label>
        <label>Tarif habituel (€)<input class="champ" id="e-tarif" inputmode="decimal" value="${esc(e.tarif ?? "")}"></label></div>
      <label>Dernière intervention<input class="champ" id="e-der" type="date" value="${esc(e.derniereIntervention || "")}"></label>
      <label>Prochaine échéance<input class="champ" id="e-ech" type="date" value="${esc(e.prochaineEcheance || "")}"></label>
      <div class="champ-l">Photo<div class="photos" id="e-photo"></div></div>
      <button class="btn p g" type="submit">${ic("check")}Enregistrer</button>
      ${id ? `<button class="btn l danger" type="button" id="e-suppr">Supprimer l’équipement</button>` : ""}
    </form>`);
  let photo = e.photo || "";
  const dessinerPhoto = async () => {
    const z = f.querySelector("#e-photo");
    if (photo) {
      const { lireMedia } = await import("../store.js");
      const src = await lireMedia(photo).catch(() => "");
      z.innerHTML = `<div class="photo">${src ? `<img src="${esc(src)}" alt="Photo de l’équipement">` : ""}<button type="button" aria-label="Retirer la photo" id="e-ph-x">×</button></div>`;
      z.querySelector("#e-ph-x").addEventListener("click", () => { photo = ""; dessinerPhoto(); });
    } else {
      z.innerHTML = `<label class="ajout-photo" style="position:relative">${ic("camera")}<br>Prendre une photo<input type="file" accept="image/*" capture="environment" id="e-ph-in"></label>`;
      z.querySelector("#e-ph-in").addEventListener("change", async (ev) => {
        const fi = ev.target.files?.[0]; if (!fi) return;
        const { compresserImage } = await import("./kit.js");
        const { enregistrerMedia } = await import("../store.js");
        photo = enregistrerMedia(await compresserImage(fi), { type: "equipement" });
        dessinerPhoto();
      });
    }
  };
  dessinerPhoto();
  // Proposer l'échéance quand on saisit la dernière intervention.
  const majEch = () => { const p = prochaineEcheance(f.querySelector("#e-der").value, nombre(f.querySelector("#e-per").value)); if (p) f.querySelector("#e-ech").value = p; };
  f.querySelector("#e-der").addEventListener("change", majEch);
  f.querySelector("#e-per").addEventListener("change", majEch);
  f.querySelector("#e-suppr")?.addEventListener("click", async () => {
    if (!(await confirmer({ titre: "Supprimer cet équipement ?", texte: "Ses échéances ne seront plus suivies. L’historique des interventions est conservé.", ok: "Supprimer", danger: true }))) return;
    supprimer("equipements", id, { journal: "equipement_supprime" }); toast("Équipement supprimé.");
  });
  f.querySelector("#f-eq").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const d = { clientId: e.clientId, type: f.querySelector("#e-type").value.trim(), prestation: f.querySelector("#e-presta").value.trim(),
      periodicite: nombre(f.querySelector("#e-per").value) || m.periodicite, tarif: nombre(f.querySelector("#e-tarif").value) || "",
      derniereIntervention: f.querySelector("#e-der").value || "", prochaineEcheance: f.querySelector("#e-ech").value || "", photo };
    f.querySelectorAll("[data-k]").forEach((i) => { d[i.dataset.k] = i.value.trim(); });
    if (d.prochaineEcheance !== (e.prochaineEcheance || "")) { d.reportAu = ""; d.refusEcheance = ""; }
    if (id) modifier("equipements", id, d, { journal: "equipement_modifie" }); else enregistrer("equipements", d, { journal: "equipement_cree" });
    fermer(); toast("Équipement enregistré.");
  });
}

// Bouton central « + ».
export function menuAjout() {
  const f = feuille(`<h2>Ajouter</h2><div class="pile">
    <button class="btn g" data-m="client">${ic("users")}Un client</button>
    <button class="btn g" data-m="rdv">${ic("cal")}Un rendez-vous</button>
    <button class="btn p g" data-m="int">${ic("play")}Une intervention maintenant</button></div>`);
  f.querySelectorAll("[data-m]").forEach((b) => b.addEventListener("click", () => {
    const m = b.dataset.m;
    if (m === "client") formClient();
    if (m === "rdv") formIntervention({});
    if (m === "int") interventionMaintenant();
  }));
}

// Intervention imprévue : on choisit le client, l'intervention est créée maintenant et le bon s'ouvre.
function interventionMaintenant() {
  if (!S.clients.length) return formClient();
  const f = feuille(`<h2>Intervention maintenant</h2><p class="sous">Choisissez le client, le bon d’intervention s’ouvre.</p>
    <div class="recherche">${ic("search")}<input class="champ" id="im-q" type="search" placeholder="Rechercher un client…" autocomplete="off"></div><div id="im-l"></div>`);
  const dessiner = () => {
    const q = f.querySelector("#im-q").value.toLowerCase();
    f.querySelector("#im-l").innerHTML = [...S.clients].sort((a, b) => a.nom.localeCompare(b.nom, "fr")).filter((c) => !q || (c.nom + " " + (c.commune || "")).toLowerCase().includes(q)).slice(0, 30)
      .map((c) => `<button class="client-l" data-c="${esc(c.id)}"><span class="avatar">${esc(initiales(c.nom))}</span><span class="infos"><b>${esc(c.nom)}</b><span>${esc(c.commune || "")}</span></span></button>`).join("");
  };
  dessiner();
  f.querySelector("#im-q").addEventListener("input", dessiner);
  f.querySelector("#im-l").addEventListener("click", (e) => {
    const b = e.target.closest("[data-c]"); if (!b) return;
    const eqs = equipementsDe(b.dataset.c), d = new Date();
    const eq = eqs[0];
    const iid = enregistrer("interventions", { clientId: b.dataset.c, equipementId: eq?.id || "", prestation: eq?.prestation || M().prestations[0], date: today(),
      heure: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`, duree: 60, etat: "en_cours", montant: Number(eq?.tarif) || 0, facturation: "a_facturer" }, { journal: "intervention_creee" });
    fermer(); location.hash = "bon/" + iid;
  });
}
export { nouvelId, fDate };
