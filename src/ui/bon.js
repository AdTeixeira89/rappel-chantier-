import { S, modifier, enregistrerMedia, lireMedia, tracer, ecritEnAttente, onChange } from "../store.js";
import { esc, ic, eur2, cap, feuille, fermer, toast, confirmer, nombre, compresserImage, partagerOuTelecharger, adresseComplete, itineraire, telHref } from "./kit.js";
import { M, clientDe, equipementDe, interventionsDu, reglages } from "./donnees.js";
import { majApresIntervention, prochaineEcheance } from "../domain/echeances.js";
import { today, fDate, fLong, fHeure } from "../domain/dates.js";
import { nomFichierBon } from "../domain/noms.js";

// Brouillon du bon gardé sur l'appareil à chaque saisie : rien n'est perdu si l'app se ferme ou si le réseau tombe.
const CLE = (id) => "rc-bon-" + id;
const lireBrouillon = (id) => { try { return JSON.parse(localStorage.getItem(CLE(id)) || "null"); } catch { return null; } };
const garderBrouillon = (id, b) => { try { localStorage.setItem(CLE(id), JSON.stringify(b)); } catch { /* stockage plein : le bon reste en mémoire */ } };
const oublierBrouillon = (id) => { try { localStorage.removeItem(CLE(id)); } catch {} };

let b = null, iid = null, signe = false, ctx = null, canvas = null, rendu = null;
// Le bon garde sa saisie : on ne le redessine que si l'état de l'intervention change (commencée, validée, rouverte).
export const bonPerime = (id) => { const i = S.interventions.find((x) => x.id === id); return !rendu || rendu.id !== id || rendu.etat !== i?.etat; };

export function vueBon(z, id) {
  const i = S.interventions.find((x) => x.id === id);
  if (!i) { z.innerHTML = `<div class="vide">${ic("file")}<b>Intervention introuvable</b><div class="actions"><a class="btn" href="#planning">Planning</a></div></div>`; return; }
  const c = clientDe(i.clientId) || { nom: "Client supprimé" }, e = equipementDe(i.equipementId) || {}, m = M();
  iid = id;
  rendu = { id, etat: i.etat };
  const tete = `<a class="lien" href="#aujourdhui" style="display:inline-flex;align-items:center;gap:4px;text-decoration:none">${ic("chevl")}Aujourd’hui</a>
    <h1 class="titre">${esc(m.attestation)}</h1>
    <div class="bon-tete"><small>${esc(cap(fDate(i.date)))} · ${esc(fHeure(i.heure))}</small><b>${esc(c.nom)}</b>
      <span>${esc(adresseComplete(c) || "")}</span><br><span>${esc(i.prestation || "")}${e.type ? " · " + esc([e.type, e.marque, e.modele].filter(Boolean).join(" ")) : ""}</span></div>`;
  if (i.etat === "faite") return lecture(z, i, c, e, tete);

  if (i.etat === "prevue") {
    z.innerHTML = `<section>${tete}
      ${c.notesAcces || i.remarques ? `<p class="remarque">${esc([c.notesAcces, i.remarques].filter(Boolean).join(" · "))}</p>` : ""}
      <div class="actions">${adresseComplete(c) ? `<a class="btn f" href="${esc(itineraire(adresseComplete(c)))}" target="_blank" rel="noopener">${ic("route")}Itinéraire</a>` : ""}${c.tel ? `<a class="btn f" href="${esc(telHref(c.tel))}">${ic("phone")}Appeler</a>` : ""}</div>
      <button class="btn p g" style="margin-top:16px" id="b-go">${ic("play")}Commencer l’intervention</button></section>`;
    z.querySelector("#b-go").addEventListener("click", () => { modifier("interventions", id, { etat: "en_cours", debutLe: new Date().toISOString() }, { journal: "intervention_commencee" }); });
    return;
  }

  // En cours : bon à remplir.
  const prop = majApresIntervention(e, i.date, m.periodicite);
  b = lireBrouillon(id) || {
    controle: m.controle.map((l) => ({ libelle: l, ok: false })), photos: [], compteRendu: "", pieces: "",
    montant: i.montant ?? e.tarif ?? "", paiement: "CB", paiementRecu: true, prochaineEcheance: e.id ? prop.prochaineEcheance : "",
  };
  signe = false;
  z.innerHTML = `<section>${tete}
    <div class="section-t"><h2>Liste de contrôle</h2><span id="b-ctl-n"></span></div>
    <div class="taches" id="b-ctl"></div>
    <div style="display:flex;gap:8px"><input class="champ" id="b-ctl-new" placeholder="Ajouter un point de contrôle…" aria-label="Ajouter un point de contrôle"><button class="btn" id="b-ctl-add" aria-label="Ajouter">${ic("plus")}</button></div>

    <div class="section-t"><h2>Photos avant / après</h2><span>compressées avant envoi</span></div>
    <div class="photos" id="b-photos"></div>

    <div class="section-t"><h2>Compte rendu</h2></div>
    <textarea class="champ" id="b-cr" placeholder="État constaté, anomalies, conseils au client…">${esc(b.compteRendu)}</textarea>
    <div class="section-t"><h2>Pièces remplacées</h2></div>
    <input class="champ" id="b-pieces" value="${esc(b.pieces)}" placeholder="Joint de porte, électrode…">

    <div class="section-t"><h2>Prochaine échéance proposée</h2></div>
    <input class="champ" type="date" id="b-ech" value="${esc(b.prochaineEcheance)}">
    <p class="sous" style="margin-top:6px">${e.id ? `Calculée sur ${esc(e.periodicite || m.periodicite)} mois. Modifiable.` : "Aucun équipement lié : le rappel ne sera pas programmé."}</p>

    <div class="total"><label for="b-montant"><b>Montant TTC (€)</b></label><input id="b-montant" inputmode="decimal" value="${esc(b.montant)}"></div>
    <div class="choix" id="b-pay">${["CB", "Espèces", "Chèque", "Virement"].map((p) => `<button type="button" class="btn s" data-p="${p}" aria-pressed="${b.paiement === p}">${p}</button>`).join("")}</div>
    <div class="reglage"><div class="txt"><b>Paiement reçu</b><span>Sinon, l’intervention part dans « À facturer »</span></div><button type="button" class="inter" role="switch" id="b-recu" aria-checked="${!!b.paiementRecu}" aria-label="Paiement reçu"></button></div>

    <div class="section-t"><h2>Signature du client</h2></div>
    <div class="signature" id="b-sigz"><canvas id="b-sig" aria-label="Zone de signature : le client signe au doigt"></canvas><span class="hint">${esc(c.nom)} signe ici, au doigt</span></div>
    <div style="text-align:right"><button class="lien" id="b-sig-x">Effacer et recommencer</button></div>

    <button class="btn p g" id="b-ok" disabled>${ic("check")}Terminer et valider le bon</button>
    <p class="sous centre" id="b-hint" style="margin-top:8px">La signature du client est nécessaire pour valider.</p>
  </section>`;
  const $z = (s) => z.querySelector(s);
  const garder = () => garderBrouillon(id, b);
  const controle = () => {
    $z("#b-ctl").innerHTML = b.controle.map((x, k) => `<button class="tache" data-k="${k}" aria-pressed="${x.ok}"><span class="case">${ic("check")}</span>${esc(x.libelle)}</button>`).join("");
    $z("#b-ctl-n").textContent = b.controle.filter((x) => x.ok).length + " / " + b.controle.length;
  };
  controle();
  $z("#b-ctl").addEventListener("click", (ev) => { const t = ev.target.closest("[data-k]"); if (!t) return; b.controle[t.dataset.k].ok = !b.controle[t.dataset.k].ok; controle(); garder(); });
  const ajoutCtl = () => { const v = $z("#b-ctl-new").value.trim(); if (!v) return; b.controle.push({ libelle: v, ok: true }); $z("#b-ctl-new").value = ""; controle(); garder(); };
  $z("#b-ctl-add").addEventListener("click", ajoutCtl);
  $z("#b-ctl-new").addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); ajoutCtl(); } });

  const photos = async () => {
    const tuiles = await Promise.all(b.photos.map(async (p, k) => `<div class="photo"><img src="${esc(await lireMedia(p.id).catch(() => ""))}" alt="Photo ${esc(p.legende)}"><span>${esc(p.legende)}</span><button type="button" data-x="${k}" aria-label="Retirer la photo">×</button></div>`));
    $z("#b-photos").innerHTML = tuiles.join("") + ["Avant", "Après"].map((l) => `<label class="ajout-photo" style="position:relative">${ic("camera")}<br>Photo ${l.toLowerCase()}<input type="file" accept="image/*" capture="environment" data-l="${l}"></label>`).join("");
  };
  photos();
  $z("#b-photos").addEventListener("change", async (ev) => {
    const inp = ev.target.closest("[data-l]"); const f = inp?.files?.[0]; if (!f) return;
    try {
      const data = await compresserImage(f);
      const mid = enregistrerMedia(data, { type: "photo", interventionId: id, legende: inp.dataset.l });
      b.photos.push({ id: mid, legende: inp.dataset.l }); garder(); photos();
    } catch { toast("Photo illisible. Réessayez.", true); }
  });
  $z("#b-photos").addEventListener("click", (ev) => { const x = ev.target.closest("[data-x]"); if (x) { b.photos.splice(Number(x.dataset.x), 1); garder(); photos(); } });
  [["#b-cr", "compteRendu"], ["#b-pieces", "pieces"], ["#b-ech", "prochaineEcheance"], ["#b-montant", "montant"]].forEach(([s, k]) => $z(s).addEventListener("input", (ev) => { b[k] = ev.target.value; garder(); }));
  $z("#b-pay").addEventListener("click", (ev) => { const p = ev.target.closest("[data-p]"); if (!p) return; b.paiement = p.dataset.p; z.querySelectorAll("[data-p]").forEach((x) => x.setAttribute("aria-pressed", x === p)); garder(); });
  $z("#b-recu").addEventListener("click", (ev) => { b.paiementRecu = !b.paiementRecu; ev.currentTarget.setAttribute("aria-checked", b.paiementRecu); garder(); });

  // Signature au doigt.
  canvas = $z("#b-sig");
  requestAnimationFrame(() => {
    const r = canvas.getBoundingClientRect(), k = devicePixelRatio || 1;
    canvas.width = r.width * k; canvas.height = 170 * k;
    ctx = canvas.getContext("2d"); ctx.scale(k, k); ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#17222b";
  });
  let dp = null, actif = false;
  const pt = (ev) => { const r = canvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
  canvas.addEventListener("pointerdown", (ev) => { actif = true; dp = pt(ev); canvas.setPointerCapture(ev.pointerId); ev.preventDefault(); });
  canvas.addEventListener("pointermove", (ev) => {
    if (!actif || !ctx) return; const p = pt(ev);
    ctx.beginPath(); ctx.moveTo(dp.x, dp.y); ctx.lineTo(p.x, p.y); ctx.stroke(); dp = p;
    if (!signe) { signe = true; $z("#b-sigz").classList.add("signe"); $z("#b-ok").disabled = false; $z("#b-hint").textContent = "Prêt : le bon sera enregistré, même sans réseau."; }
  });
  ["pointerup", "pointercancel"].forEach((t) => canvas.addEventListener(t, () => { actif = false; }));
  $z("#b-sig-x").addEventListener("click", () => {
    if (ctx) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.restore(); }
    signe = false; $z("#b-sigz").classList.remove("signe"); $z("#b-ok").disabled = true; $z("#b-hint").textContent = "La signature du client est nécessaire pour valider.";
  });
  $z("#b-ok").addEventListener("click", () => valider(i, c, e));
}

function signatureCompacte() {
  const r = canvas.getBoundingClientRect(), o = document.createElement("canvas");
  o.width = Math.round(r.width); o.height = 170;
  const x = o.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, o.width, o.height); x.drawImage(canvas, 0, 0, o.width, 170);
  return o.toDataURL("image/png");
}

async function valider(i, c, e) {
  if (!signe) return;
  const nonCoches = b.controle.filter((x) => !x.ok).length;
  if (nonCoches && !(await confirmer({ titre: "Points non cochés", texte: `${nonCoches} point(s) de contrôle ne sont pas cochés. Ils apparaîtront comme non réalisés sur le bon. Valider quand même ?`, ok: "Valider quand même" }))) return;
  const sig = enregistrerMedia(signatureCompacte(), { type: "signature", interventionId: i.id });
  const montant = nombre(b.montant);
  const maj = {
    etat: "faite", controle: b.controle, photos: b.photos, compteRendu: b.compteRendu.trim(), pieces: b.pieces.trim(), montant,
    paiement: b.paiement, paiementRecu: !!b.paiementRecu, facturation: b.paiementRecu ? "paye" : "a_facturer",
    prochaineEcheance: b.prochaineEcheance || "", signature: sig, signeLe: today(), finLe: new Date().toISOString(),
    numero: `${i.date.replaceAll("-", "")}-${i.id.slice(-4).toUpperCase()}`,
  };
  modifier("interventions", i.id, maj, { journal: "bon_signe" });
  if (e.id) {
    const m = majApresIntervention(e, i.date, M().periodicite);
    if (b.prochaineEcheance) m.prochaineEcheance = b.prochaineEcheance;
    modifier("equipements", e.id, m, { journal: "echeance_programmee" });
  }
  oublierBrouillon(i.id);
  b = null;
  const suivante = interventionsDu(today()).find((x) => x.id !== i.id && x.etat !== "faite");
  const f = feuille(`<div class="centre"><span class="rond-ok">${ic("check")}</span><h2>Bon validé</h2>
    <p class="sous">${esc(c.nom)} · ${esc(eur2(montant))} ${maj.paiementRecu ? "reçus" : "à facturer"}${maj.prochaineEcheance ? `<br>Prochaine échéance : ${esc(fLong(maj.prochaineEcheance))}` : ""}</p>
    <p id="b-etat-sync" class="sous"></p>
    <div class="pile"><button class="btn p g" id="b-pdf">${ic("file")}Partager le bon en PDF</button>
    ${suivante ? `<a class="btn g" href="#bon/${esc(suivante.id)}" data-ferme>${ic("route")}Suivante : ${esc(clientDe(suivante.clientId)?.nom || "")} à ${esc(fHeure(suivante.heure))}</a>` : `<a class="btn g" href="#aujourdhui" data-ferme>Retour à la journée</a>`}</div></div>`);
  // État visible : en attente d'envoi, puis envoyé.
  const etat = () => { const el = document.getElementById("b-etat-sync"); if (!el) return stop(); const att = ecritEnAttente("interventions", i.id); el.innerHTML = att ? `<span class="sync att">En attente d’envoi${S.enLigne ? "" : " (hors ligne)"}</span>` : `<span class="tag ok">${ic("check")}Envoyé et sauvegardé</span>`; };
  const stop = onChange(etat); etat();
  f.querySelector("#b-pdf").addEventListener("click", () => pdf(i.id));
}

export async function pdf(id) {
  const i = S.interventions.find((x) => x.id === id); if (!i) return;
  const c = clientDe(i.clientId) || {}, e = equipementDe(i.equipementId) || {}, p = S.profil || {};
  toast("Préparation du PDF…");
  const [{ construireBon }, signature, photos] = await Promise.all([
    import("../domain/pdf.js"),
    i.signature ? lireMedia(i.signature).catch(() => "") : "",
    Promise.all((i.photos || []).map(async (ph) => ({ data: await lireMedia(ph.id).catch(() => ""), legende: ph.legende }))),
  ]);
  const doc = construireBon({ artisan: p, client: c, equipement: e, intervention: i, attestation: M().attestation, signature, photos });
  const res = await partagerOuTelecharger(doc.output("blob"), nomFichierBon(i, c), { titre: M().attestation, texte: `${M().attestation} — ${c.nom}` });
  if (res !== "annule") { modifier("interventions", id, { pdfLe: new Date().toISOString() }, { journal: "pdf_" + res }); }
}

async function lecture(z, i, c, e, tete) {
  z.innerHTML = `<section>${tete}
    <p><span class="tag ok">${ic("check")}Bon signé le ${esc(fLong(i.signeLe || i.date))}</span> ${ecritEnAttente("interventions", i.id) ? `<span class="sync att">En attente d’envoi</span>` : ""}</p>
    <div class="section-t"><h2>Contrôles</h2></div>
    <div class="carte"><ul class="histo">${(i.controle || []).map((x) => `<li>${x.ok ? "✓" : "—"} ${esc(x.libelle)}</li>`).join("") || "<li>—</li>"}</ul></div>
    ${i.compteRendu ? `<div class="section-t"><h2>Compte rendu</h2></div><div class="carte">${esc(i.compteRendu)}</div>` : ""}
    ${i.pieces ? `<div class="section-t"><h2>Pièces remplacées</h2></div><div class="carte">${esc(i.pieces)}</div>` : ""}
    <div class="photos" id="l-photos" style="margin-top:14px"></div>
    <div class="total"><b>Montant TTC · ${esc(i.paiement || "")} ${i.paiementRecu ? "reçu" : "prévu"}</b><b style="font-size:1.4rem">${esc(eur2(i.montant))}</b></div>
    ${i.prochaineEcheance ? `<div class="encart">${ic("cal")}<span>Prochaine échéance : <b>${esc(fLong(i.prochaineEcheance))}</b>. Le rappel est programmé automatiquement.</span></div>` : ""}
    <div class="section-t"><h2>Signature</h2></div><div class="signature signe" id="l-sig"></div>
    <div class="pile" style="margin-top:16px"><button class="btn p g" id="l-pdf">${ic("file")}Partager le bon en PDF</button>
      <button class="btn l" id="l-corriger">${ic("pen")}Corriger ce bon</button></div></section>`;
  z.querySelector("#l-pdf").addEventListener("click", () => pdf(i.id));
  z.querySelector("#l-corriger").addEventListener("click", async () => {
    if (!(await confirmer({ titre: "Corriger le bon ?", texte: "Le bon repasse en cours et devra être signé de nouveau.", ok: "Corriger" }))) return;
    garderBrouillon(i.id, { controle: i.controle || [], photos: i.photos || [], compteRendu: i.compteRendu || "", pieces: i.pieces || "", montant: i.montant, paiement: i.paiement || "CB", paiementRecu: !!i.paiementRecu, prochaineEcheance: i.prochaineEcheance || "" });
    modifier("interventions", i.id, { etat: "en_cours" }, { journal: "bon_rouvert" });
  });
  const sig = i.signature ? await lireMedia(i.signature).catch(() => "") : "";
  const zs = z.querySelector("#l-sig"); if (zs && /^data:image\/png;base64,/.test(sig)) zs.innerHTML = `<img src="${esc(sig)}" alt="Signature de ${esc(c.nom)}">`;
  const ph = await Promise.all((i.photos || []).map(async (p) => `<div class="photo"><img src="${esc(await lireMedia(p.id).catch(() => ""))}" alt="Photo ${esc(p.legende)}"><span>${esc(p.legende)}</span></div>`));
  const zp = z.querySelector("#l-photos"); if (zp) zp.innerHTML = ph.join("");
}
export { prochaineEcheance, reglages, fermer };
