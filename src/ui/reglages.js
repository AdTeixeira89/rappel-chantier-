import { auth, modeLocal } from "../firebase.js";
import { EmailAuthProvider, reauthenticateWithCredential, deleteUser, signOut } from "firebase/auth";
import { S, profil, modifier, tracer, toutesLesDonnees, idsDe, lot } from "../store.js";
import { esc, ic, eur, pl, feuille, fermer, toast, confirmer, partagerOuTelecharger, messageErreur } from "./kit.js";
import { M, reglages, REGLAGES_DEFAUT, clientDe, aDesDemos } from "./donnees.js";
import { listeMetiers, metier } from "../domain/metiers.js";
import { rappelsProgrammes } from "../domain/rappels.js";
import { today, diffDays, addDays, fLong, fCourt } from "../domain/dates.js";
import { doc, deleteDoc } from "firebase/firestore";
import { db } from "../firebase.js";

const ESSAI = 30;

export function vueReglages(z) {
  const p = S.profil || {}, r = reglages();
  const prog = rappelsProgrammes({ clients: S.clients, equipements: S.equipements, interventions: S.interventions, rappels: S.rappels, jour: today(), reglages: r });
  const restant = p.essaiDebut ? ESSAI - diffDays(p.essaiDebut, today()) : ESSAI;
  const envois = [...S.envois].sort((a, b) => String(b.le).localeCompare(String(a.le))).slice(0, 30);
  z.innerHTML = `<section><h1 class="titre">Réglages</h1>
    <div class="carte"><div class="section-t" style="margin-top:0"><h2>Mon profil</h2><button class="btn s" data-profil>${ic("pen")}Modifier</button></div>
      <p style="margin:0"><b>${esc(p.nom || "Nom à compléter")}</b>${p.entreprise ? " · " + esc(p.entreprise) : ""}<br>
      <span class="detail">${esc([M().nom, p.zone, p.tel, p.email].filter(Boolean).join(" · "))}</span></p></div>

    <div class="carte"><div class="section-t" style="margin-top:0"><h2>Rappels</h2></div>
      <div class="reglage"><div class="txt"><b>Afficher dans « À rappeler »</b><span>Jours avant l’échéance</span></div><select class="champ" style="width:auto" id="r-delai">${[15, 30, 45, 60].map((d) => `<option value="${d}"${r.delaiAffichage === d ? " selected" : ""}>${d} jours</option>`).join("")}</select></div>
      <div class="reglage"><div class="txt"><b>E-mail automatique au client</b><span>Envoyé ${esc(r.avanceJours)} jours avant l’échéance, avec un lien pour demander un rendez-vous</span></div><button class="inter" role="switch" data-sw="email" aria-checked="${r.email !== false}" aria-label="E-mail automatique"></button></div>
      <div class="reglage"><div class="txt"><b>SMS automatique (option)</b><span>Facturé au coût de l’envoi, affiché avant chaque lot</span></div><button class="inter" role="switch" data-sw="sms" aria-checked="${!!r.sms}" aria-label="SMS automatique"></button></div>
      <div class="reglage"><div class="txt"><b>Envoi automatique</b><span>Jours avant l’échéance</span></div><select class="champ" style="width:auto" id="r-avance">${[15, 21, 30, 45].map((d) => `<option value="${d}"${Number(r.avanceJours) === d ? " selected" : ""}>${d} jours</option>`).join("")}</select></div>
      <div class="reglage"><div class="txt"><b>Messages</b><span>E-mail, SMS de rappel, SMS de confirmation</span></div><button class="btn s" data-modeles>Modifier</button></div></div>

    <div class="section-t"><h2>Prochains rappels automatiques</h2><span>${pl(prog.length, "envoi prévu", "envois prévus")}</span></div>
    ${prog.length ? `<div class="carte"><p class="sous" style="margin:0 0 6px">Partent au prochain passage automatique (chaque matin à 8 h). Touchez pour exclure.</p><ul class="histo">${prog.map((x) => `<li><div class="l1"><span><b>${esc(x.client.nom)}</b> · ${x.canal === "sms" ? "SMS" : "E-mail"}</span><span class="m"><button class="btn s" data-excl="${esc(x.equipement.id)}|${esc(x.echeance)}">Exclure</button></span></div><span class="detail">${esc(x.equipement.prestation || "")} · échéance ${esc(fCourt(x.echeance))}</span></li>`).join("")}</ul>
      ${r.sms && prog.some((x) => x.canal === "sms") ? `<p class="sous">${pl(prog.filter((x) => x.canal === "sms").length, "SMS")} · coût estimé ${esc(eur(prog.filter((x) => x.canal === "sms").length * 0.08))}</p>` : ""}</div>` : `<p class="sous">Aucun rappel automatique à envoyer pour le moment.</p>`}

    <div class="section-t"><h2>Journal des envois</h2><span>preuve d’envoi</span></div>
    ${envois.length ? `<div class="carte"><ul class="histo">${envois.map((e) => `<li><div class="l1"><span class="d">${esc(fCourt(String(e.le).slice(0, 10)))}</span><span>${esc(clientDe(e.clientId)?.nom || e.destinataire || "")} · ${e.canal === "sms" ? "SMS" : "E-mail"}</span><span class="m"><span class="tag ${e.etat === "envoye" ? "ok" : e.etat === "echec" ? "retard" : ""}">${esc({ envoye: "Envoyé", echec: "Échec", ouvert: "Ouvert", repondu: "Réponse reçue" }[e.etat] || e.etat)}</span></span></div>${e.erreur ? `<span class="detail">${esc(e.erreur)}</span>` : ""}</li>`).join("")}</ul></div>` : `<p class="sous">Aucun envoi automatique pour l’instant.</p>`}

    ${modeLocal ? "" : `<div class="section-t"><h2>Abonnement</h2></div>
    <div class="carte">${restant > 0 ? `<p style="margin:0"><b>Essai gratuit : ${pl(restant, "jour restant", "jours restants")}</b><br><span class="detail">Jusqu’au ${esc(fLong(addDays(p.essaiDebut || today(), ESSAI)))}</span></p>` : `<p style="margin:0"><b>Essai terminé</b></p>`}
      <ul class="histo"><li><div class="l1"><b>Solo</b><span class="m">14,99 € HT / mois</span></div><span class="detail">Sans engagement</span></li>
      <li><div class="l1"><b>Jusqu’à 3 utilisateurs</b><span class="m">24,99 € HT / mois</span></div></li>
      <li><div class="l1"><b>SMS</b><span class="m">au coût, ou en pack</span></div><span class="detail">Le coût est affiché avant chaque envoi</span></li></ul>
      <p class="sous" style="margin:8px 0 0">Si l’abonnement s’arrête, vos données restent consultables et exportables.</p></div>`}

    <div class="section-t"><h2>Mes données</h2></div>
    ${modeLocal ? `<div class="bandeau info">Vos données sont enregistrées sur ce téléphone uniquement. Faites une sauvegarde de temps en temps et gardez le fichier (e-mail, Drive…).</div>` : ""}
    <div class="pile"><button class="btn l" data-export>${ic("file")}Exporter toutes mes données (sauvegarde)</button>
      <label class="btn l" style="position:relative">${ic("cloud")}Restaurer une sauvegarde<input type="file" accept=".json,application/json" id="r-restaurer" style="position:absolute;opacity:0;width:1px;height:1px"></label>
      ${aDesDemos() ? `<button class="btn l" data-g="effacer-demo">Effacer les données de démonstration</button>` : `<button class="btn l" data-g="demo">Recharger les données de démonstration</button>`}
      <button class="btn l" data-journal>Journal d’actions</button>
      ${modeLocal ? "" : `<button class="btn l" data-g="deconnexion">Se déconnecter</button>`}
      <button class="btn l danger" data-suppr>${modeLocal ? "Effacer toutes mes données de ce téléphone" : "Supprimer mon compte et toutes mes données"}</button></div>
    ${modeLocal ? "" : `<p class="sous" style="margin-top:14px">Connecté : ${esc(auth.currentUser?.email || "")}</p>`}</section>`;

  z.querySelector("[data-profil]").addEventListener("click", formProfil);
  z.querySelector("[data-modeles]").addEventListener("click", formModeles);
  const regler = (patch) => profil({ reglages: { ...reglages(), ...patch } });
  z.querySelector("#r-delai").addEventListener("change", (e) => regler({ delaiAffichage: Number(e.target.value) }));
  z.querySelector("#r-avance").addEventListener("change", (e) => regler({ avanceJours: Number(e.target.value) }));
  z.querySelectorAll("[data-sw]").forEach((b) => b.addEventListener("click", () => { const v = b.getAttribute("aria-checked") !== "true"; regler({ [b.dataset.sw]: v }); tracer("reglage_" + b.dataset.sw, { actif: v }); }));
  z.querySelectorAll("[data-excl]").forEach((b) => b.addEventListener("click", () => {
    const [eid, ech] = b.dataset.excl.split("|"); const e = S.equipements.find((x) => x.id === eid); if (!e) return;
    modifier("equipements", eid, { exclusions: [...new Set([...(e.exclusions || []), ech])] }, { journal: "rappel_exclu" });
    toast("Client exclu du rappel automatique pour cette échéance.");
  }));
  z.querySelector("[data-export]").addEventListener("click", exporterTout);
  z.querySelector("[data-journal]").addEventListener("click", journal);
  z.querySelector("[data-suppr]").addEventListener("click", supprimerCompte);
  z.querySelector("#r-restaurer").addEventListener("change", (e) => restaurer(e.target.files?.[0]));
}

function formProfil() {
  const p = S.profil || {};
  const f = feuille(`<h2>Mon profil</h2><form class="form" id="f-p" novalidate>
    <label>Prénom et nom<input class="champ" id="p-nom" value="${esc(p.nom)}" autocomplete="name"></label>
    <label>Entreprise<input class="champ" id="p-ent" value="${esc(p.entreprise)}" autocomplete="organization"></label>
    <label>Métier principal<select class="champ" id="p-met">${listeMetiers().map((m) => `<option value="${m.id}"${m.id === (p.metier || "ramonage") ? " selected" : ""}>${esc(m.nom)}</option>`).join("")}</select></label>
    <div class="deux"><label>Téléphone<input class="champ" id="p-tel" type="tel" value="${esc(p.tel)}"></label><label>E-mail<input class="champ" id="p-mail" type="email" value="${esc(p.email)}"></label></div>
    <label>Zone d’intervention<input class="champ" id="p-zone" value="${esc(p.zone)}"></label>
    <label>Adresse de l’entreprise (pour le bon)<input class="champ" id="p-adr" value="${esc(p.adresse)}"></label>
    <label>SIRET (pour le bon)<input class="champ" id="p-siret" inputmode="numeric" value="${esc(p.siret)}"></label>
    <button class="btn p g" type="submit">${ic("check")}Enregistrer</button></form>`);
  f.querySelector("#f-p").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = (s) => f.querySelector(s).value.trim();
    profil({ nom: v("#p-nom"), entreprise: v("#p-ent"), metier: v("#p-met"), tel: v("#p-tel"), email: v("#p-mail"), zone: v("#p-zone"), adresse: v("#p-adr"), siret: v("#p-siret") });
    tracer("profil_modifie"); fermer(); toast("Profil enregistré.");
  });
}

function formModeles() {
  const r = reglages();
  const f = feuille(`<h2>Messages</h2><p class="sous">Variables : {client}, {prestation}, {echeance}, {date}, {heure}, {artisan}, {entreprise}, {lien}.</p>
    <form class="form" id="f-m">
      <label>E-mail de rappel<textarea class="champ" id="m-mail" style="min-height:150px">${esc(r.modeleEmail)}</textarea></label>
      <label>SMS de rappel<textarea class="champ" id="m-sms">${esc(r.modeleSms)}</textarea></label>
      <label>SMS de confirmation de rendez-vous<textarea class="champ" id="m-conf">${esc(r.modeleConfirm)}</textarea></label>
      <button class="btn p g" type="submit">${ic("check")}Enregistrer</button>
      <button class="btn l" type="button" id="m-def">Revenir aux messages d’origine</button></form>`);
  f.querySelector("#m-def").addEventListener("click", () => {
    f.querySelector("#m-mail").value = REGLAGES_DEFAUT.modeleEmail; f.querySelector("#m-sms").value = REGLAGES_DEFAUT.modeleSms; f.querySelector("#m-conf").value = REGLAGES_DEFAUT.modeleConfirm;
  });
  f.querySelector("#f-m").addEventListener("submit", (e) => {
    e.preventDefault();
    profil({ reglages: { ...reglages(), modeleEmail: f.querySelector("#m-mail").value.trim() || REGLAGES_DEFAUT.modeleEmail, modeleSms: f.querySelector("#m-sms").value.trim() || REGLAGES_DEFAUT.modeleSms, modeleConfirm: f.querySelector("#m-conf").value.trim() || REGLAGES_DEFAUT.modeleConfirm } });
    tracer("modeles_modifies"); fermer(); toast("Messages enregistrés.");
  });
}

async function exporterTout() {
  if (!S.enLigne && !modeLocal) return toast("L’export complet demande du réseau, pour être sûr de tout récupérer.", true);
  toast("Préparation de l’export…");
  try {
    const d = await toutesLesDonnees();
    await partagerOuTelecharger(new Blob([JSON.stringify(d, null, 2)], { type: "application/json" }), `Rappel Chantier sauvegarde ${today()}.json`);
    tracer("export_complet");
  } catch (e) { toast(messageErreur(e), true); }
}

function journal() {
  const l = S.journal.slice(0, 60);
  feuille(`<h2>Journal d’actions</h2><p class="sous">Qui a fait quoi et quand, pour retrouver une erreur sans deviner.</p>
    ${l.length ? `<ul class="histo">${l.map((j) => `<li><div class="l1"><span class="d">${esc(j.le?.toDate ? j.le.toDate().toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "en attente")}</span><span>${esc(j.action.replaceAll("_", " "))}</span></div><span class="detail">${esc(j.par || "")}</span></li>`).join("")}</ul>` : `<p class="sous">Vide.</p>`}`);
}

async function supprimerCompte() {
  const f = feuille(`<h2>Supprimer mon compte</h2>
    <p class="sous">Tous vos clients, équipements, interventions, bons, photos et le compte lui-même seront supprimés définitivement. Pensez à exporter vos données avant.</p>
    <form class="form" id="f-s" novalidate>
      <label>Tapez SUPPRIMER pour confirmer<input class="champ" id="s-ok" autocomplete="off"></label>
      ${modeLocal ? "" : `<label>Votre mot de passe<input class="champ" id="s-mdp" type="password" autocomplete="current-password"></label>`}
      <button class="btn g danger" type="submit">Supprimer définitivement</button></form>`);
  f.querySelector("#f-s").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (f.querySelector("#s-ok").value.trim().toUpperCase() !== "SUPPRIMER") return toast("Tapez SUPPRIMER pour confirmer.", true);
    if (!S.enLigne && !modeLocal) return toast("La suppression demande du réseau.", true);
    const u = auth.currentUser;
    try {
      if (!modeLocal) await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, f.querySelector("#s-mdp").value));
      toast("Suppression en cours…");
      const ops = [];
      for (const col of ["medias", "journal", "envois", "rappels", "interventions", "equipements", "clients"]) for (const id of await idsDe(col)) ops.push({ col, id, supprimer: true });
      await lot(ops);
      await deleteDoc(doc(db, `artisans/${u.uid}`));
      if (modeLocal) { location.hash = "aujourdhui"; location.reload(); return; }
      await deleteUser(u);
      fermer();
    } catch (err) { toast(messageErreur(err), true); }
  });
}
// Restauration d'une sauvegarde exportée : remet chaque document à l'identique (les existants de même identifiant sont remplacés).
async function restaurer(fichier) {
  if (!fichier) return;
  let d;
  try { d = JSON.parse(await fichier.text()); } catch { return toast("Ce fichier n’est pas une sauvegarde Rappel Chantier.", true); }
  const COLS = ["clients", "equipements", "interventions", "rappels", "medias", "journal"];
  if (!d || !COLS.some((c) => Array.isArray(d[c]))) return toast("Ce fichier n’est pas une sauvegarde Rappel Chantier.", true);
  const n = (d.clients || []).length;
  if (!(await confirmer({ titre: "Restaurer la sauvegarde ?", texte: `${pl(n, "client")} et leurs interventions du ${String(d.exporteLe || "").slice(0, 10)}. Les fiches de même identifiant seront remplacées, les autres sont conservées.`, ok: "Restaurer" }))) return;
  const propre = (o) => { const { id, creeLe, majLe, ...r } = o; return JSON.parse(JSON.stringify(r, (k, v) => (v && typeof v === "object" && "seconds" in v && "nanoseconds" in v ? undefined : v))); };
  const ops = [];
  for (const col of COLS) for (const o of d[col] || []) if (o?.id) ops.push({ col, id: o.id, data: propre(o) });
  lot(ops);
  if (d.profil) { const { id, creeLe, majLe, ...p } = d.profil; profil(p); }
  tracer("sauvegarde_restauree", { nb: ops.length });
  toast(`Sauvegarde restaurée : ${pl(n, "client")}.`);
}
export { metier, signOut };
