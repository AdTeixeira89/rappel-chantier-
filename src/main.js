import "./styles.css";
import { auth, modeLocal } from "./firebase.js";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { S, demarrer, arreter, onChange, onErreur, profil, tracer } from "./store.js";
import { $, ic, esc, toast, fermer, ouverte, messageErreur, feuille } from "./ui/kit.js";
import { listeMetiers } from "./domain/metiers.js";
import { ecranConnexion } from "./ui/auth.js";
import { aRappeler, M, aDesDemos } from "./ui/donnees.js";
import { chargerDemo, effacerDemo } from "./demo.js";
import { vueAujourdhui } from "./ui/aujourdhui.js";
import { vueClients, vueFicheClient, menuAjout } from "./ui/clients.js";
import { vueImport } from "./ui/import.js";
import { vuePlanning } from "./ui/planning.js";
import { vueBon, bonPerime } from "./ui/bon.js";
import { vueSuivi } from "./ui/suivi.js";
import { vueReglages } from "./ui/reglages.js";
import { today } from "./domain/dates.js";
// Service worker : application installable et utilisable hors ligne (pas en mode essai).
if (import.meta.env.MODE !== "essai") import("virtual:pwa-register").then((m) => m.registerSW({ immediate: true })).catch(() => {});

const racine = $("racine");
let inscription = null;

// Routes : #aujourdhui, #clients, #client/<id>, #planning, #bon/<id>, #suivi, #reglages, #import
const VUES = {
  aujourdhui: vueAujourdhui, clients: vueClients, client: vueFicheClient, planning: vuePlanning,
  bon: vueBon, suivi: vueSuivi, reglages: vueReglages, import: vueImport,
};
// Écrans qui gardent leur saisie : on ne les redessine pas à chaque changement des données.
const STABLES = new Set(["bon", "import"]);
const route = () => { const [nom, id] = location.hash.slice(1).split("/"); return { nom: VUES[nom] ? nom : "aujourdhui", id: id ? decodeURIComponent(id) : "" }; };
export const aller = (h) => { if (location.hash === "#" + h) dessiner(true); else location.hash = h; };
window.__aller = aller;

function coque() {
  racine.innerHTML = `<div class="app">
    <header class="tete">
      <span class="logo">${ic("flame")}</span>
      <div class="qui"><b>Rappel Chantier</b><span id="t-qui"></span></div>
      <span id="t-sync"></span>
      <a class="rond" href="#reglages" aria-label="Réglages">${ic("gear")}</a>
    </header>
    <main class="vue" id="vue"></main>
    <nav class="barre" aria-label="Navigation principale">
      <a class="tab" href="#aujourdhui" data-t="aujourdhui">${ic("home")}Aujourd’hui<span class="pastille" id="p-rap" hidden></span></a>
      <a class="tab" href="#clients" data-t="clients">${ic("users")}Clients</a>
      <button class="plus-c" id="b-plus" aria-label="Ajouter un client, un rendez-vous ou une intervention">${ic("plus")}</button>
      <a class="tab" href="#planning" data-t="planning">${ic("cal")}Planning</a>
      <a class="tab" href="#suivi" data-t="suivi">${ic("chart")}Suivi</a>
    </nav>
    <div class="toast" id="toast" role="status">${ic("check")}<span></span></div>
    <div class="voile" id="voile"><div class="feuille" role="dialog" aria-modal="true"><div class="poignee"></div><div id="feuille-contenu"></div></div></div>
  </div>`;
  $("voile").addEventListener("click", (e) => { if (e.target.id === "voile") fermer(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && ouverte()) fermer(); });
  $("b-plus").addEventListener("click", menuAjout);
}

let derniere = "";
function dessiner(force = false) {
  if (!S.uid || !$("vue")) return;
  const r = route(), cle = r.nom + "/" + r.id;
  // En-tête, pastille, état de synchronisation.
  const p = S.profil || {};
  $("t-qui").textContent = [p.nom, M().nom].filter(Boolean).join(" · ");
  const n = S.pret ? aRappeler().length : 0;
  $("p-rap").hidden = !n; $("p-rap").textContent = n;
  const attente = S.enAttente.size;
  $("t-sync").innerHTML = !S.enLigne ? `<span class="sync off" title="Les modifications partiront au retour du réseau">Hors ligne${attente ? " · " + attente + " en attente" : ""}</span>`
    : attente ? `<span class="sync att">${attente} en attente d’envoi</span>` : "";
  document.querySelectorAll(".tab").forEach((t) => {
    const actif = t.dataset.t === r.nom || (r.nom === "client" && t.dataset.t === "clients") || (r.nom === "bon" && t.dataset.t === "planning") || (r.nom === "import" && t.dataset.t === "clients");
    t.classList.toggle("on", actif);
    if (actif) t.setAttribute("aria-current", "page"); else t.removeAttribute("aria-current");
  });
  if (!S.pret) { $("vue").innerHTML = `<p class="chargement">Chargement de vos clients…</p>`; return; }
  if (!force && cle === derniere && STABLES.has(r.nom) && !(r.nom === "bon" && bonPerime(r.id))) return;
  const changement = cle !== derniere;
  derniere = cle;
  VUES[r.nom]($("vue"), r.id, { changement });
  if (changement) scrollTo(0, 0);
}
addEventListener("hashchange", () => { if (ouverte()) fermer(); dessiner(); });
onChange(() => dessiner());
onErreur((e) => { console.error(e); toast(messageErreur(e), true); });

// Actions globales, utilisables par tous les écrans via data-g.
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-g]");
  if (!b) return;
  const a = b.dataset.g;
  if (a === "demo") { chargerDemo(); toast("Données de démonstration chargées."); }
  if (a === "effacer-demo") { await effacerDemo(); toast("Données de démonstration effacées. À vous de jouer !"); }
  if (a === "deconnexion") { tracer("deconnexion"); await signOut(auth); }
});

onAuthStateChanged(auth, (u) => {
  if (!u) { arreter(); derniere = ""; ecranConnexion(racine, { onInscription: (d) => { inscription = d; } }); return; }
  coque();
  demarrer(u.uid);
  // Premier lancement : création du profil puis données de démonstration fictives.
  const stop = onChange(() => {
    if (!S.pret) return;
    stop();
    if (!S.profil && modeLocal) return bienvenue();
    if (!S.profil) {
      const d = inscription || { nom: "", metier: "ramonage", email: u.email };
      profil({ nom: d.nom, metier: d.metier, email: u.email, entreprise: "", tel: "", zone: "", essaiDebut: today(), cree: today() });
      tracer("compte_cree");
      setTimeout(() => { chargerDemo(); toast("Bienvenue ! Des clients fictifs sont chargés pour découvrir l’app."); }, 300);
    }
  });
  dessiner();
});
// Premier lancement sans compte (mode local) : prénom, métier, puis exemples ou démarrage à vide.
function bienvenue() {
  const f = feuille(`<h2>Bienvenue</h2><p class="sous">Vos clients restent sur ce téléphone. Deux questions pour commencer.</p>
    <form class="form" id="f-bv" novalidate>
      <label>Prénom et nom<input class="champ" id="bv-nom" autocomplete="name"></label>
      <label>Métier principal<select class="champ" id="bv-metier">${listeMetiers().map((m) => `<option value="${m.id}">${esc(m.nom)}</option>`).join("")}</select></label>
      <button class="btn p g" type="submit" data-demo="1">Commencer avec des clients d’exemple</button>
      <button class="btn g" type="submit" data-demo="0">Commencer à vide</button>
    </form>`);
  let demo = "1";
  f.querySelectorAll("[data-demo]").forEach((b) => b.addEventListener("click", () => { demo = b.dataset.demo; }));
  f.querySelector("#f-bv").addEventListener("submit", (e) => {
    e.preventDefault();
    profil({ nom: f.querySelector("#bv-nom").value.trim(), metier: f.querySelector("#bv-metier").value, email: "", entreprise: "", tel: "", zone: "", essaiDebut: today(), cree: today() });
    tracer("compte_cree");
    fermer();
    if (demo === "1") setTimeout(() => { chargerDemo(); toast("Clients fictifs chargés. Effacez-les quand vous voulez."); }, 300);
  });
}
// Demande au navigateur de ne pas effacer les données locales.
if (modeLocal && navigator.storage?.persist) navigator.storage.persist().catch(() => {});
export { esc, aDesDemos };
