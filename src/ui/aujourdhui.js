import { S, enregistrer, modifier, nouvelId, tracer } from "../store.js";
import { esc, ic, eur, pl, cap, telHref, smsHref, itineraire, adresseComplete, feuille, fermer, toast } from "./kit.js";
import { M, aRappeler, interventionsDu, clientDe, equipementDe, reglages, prenom, aDesDemos, artisanNom } from "./donnees.js";
import { formIntervention } from "./intervention-form.js";
import { grouperParCommune } from "../domain/planning.js";
import { today, addDays, fDate, fLong, fCourt, fHeure } from "../domain/dates.js";
import { remplir } from "../domain/rappels.js";

export function texteSmsRappel(l) {
  const r = reglages();
  return remplir(r.modeleSms, { artisan: artisanNom(), entreprise: S.profil?.entreprise || "", client: l.client.nom, prestation: (l.equipement.prestation || "entretien").toLowerCase(), echeance: fLong(l.echeance), lien: "" });
}
const etiquette = (j) => j < 0 ? `Échue depuis ${pl(-j, "jour")}` : j === 0 ? "Échéance aujourd’hui" : `Échéance dans ${pl(j, "jour")}`;

// Réponse du client au lien du rappel automatique, pour cette échéance.
function reponseClient(l) {
  const r = S.rappels.find((x) => x.equipementId === l.equipement.id && x.echeance === l.echeance && x.etat === "repondu");
  if (!r) return "";
  return r.reponse === "confirme" ? `<span class="tag rdv">${ic("check")}Demande un rendez-vous</span>` : `<span class="tag">Dit que c’est déjà fait</span>`;
}

export function carteIntervention(i, { actions = true } = {}) {
  const c = clientDe(i.clientId) || { nom: "Client supprimé" };
  const e = equipementDe(i.equipementId);
  const adr = adresseComplete(c);
  const faite = i.etat === "faite";
  return `<article class="carte${faite ? " faite" : ""}">
    <div class="ligne1"><span class="heure">${esc(fHeure(i.heure))}</span><a class="nom" href="#client/${esc(c.id || "")}">${esc(c.nom)}</a>
      ${faite ? `<span class="tag ok">${ic("check")}Faite</span>` : i.etat === "en_cours" ? `<span class="tag rdv">En cours</span>` : ""}
      <span class="prix">${i.montant ? esc(eur(i.montant)) : ""}</span></div>
    <p class="detail">${esc(i.prestation || "Intervention")}${e ? " · " + esc([e.type, e.marque].filter(Boolean).join(" ")) : ""}
      ${adr ? `<span class="lieu">${ic("pin")}${esc(adr)}</span>` : ""}</p>
    ${i.remarques || c.notesAcces ? `<p class="remarque">${esc([c.notesAcces, i.remarques].filter(Boolean).join(" · "))}</p>` : ""}
    ${actions ? `<div class="actions">
      ${faite ? `<a class="btn s f" href="#bon/${esc(i.id)}">${ic("file")}Voir le bon</a>` : `
      ${adr ? `<a class="btn s" href="${esc(itineraire(adr))}" target="_blank" rel="noopener">${ic("route")}Itinéraire</a>` : ""}
      ${c.tel ? `<a class="btn s" href="${esc(telHref(c.tel))}">${ic("phone")}Appeler</a>` : ""}
      <a class="btn s p f" href="#bon/${esc(i.id)}">${ic("play")}${i.etat === "en_cours" ? "Reprendre" : "Commencer"}</a>`}
    </div>` : ""}
  </article>`;
}

export function vueAujourdhui(z) {
  const t = today(), p = S.profil || {}, m = M();
  const rap = aRappeler(t), jour = interventionsDu(t);
  const faites = jour.filter((i) => i.etat === "faite").length;
  const aFacturer = S.interventions.filter((i) => i.etat === "faite" && (!i.facturation || i.facturation === "a_facturer")).reduce((s, i) => s + (Number(i.montant) || 0), 0);
  let h = `<section><h1 class="titre">Bonjour${prenom() ? " " + esc(prenom()) : ""}</h1>
    <p class="sous">${esc(cap(fDate(t)))} · ${esc(m.nom)}${p.zone ? " · " + esc(p.zone) : ""}</p>`;
  if (aDesDemos()) h += `<div class="bandeau demo">Clients et chiffres fictifs de démonstration.<button class="lien" data-g="effacer-demo">Effacer et démarrer à vide</button></div>`;
  h += `<div class="kpis">
    <a class="kpi alerte" href="#aujourdhui" data-scroll="rappels" style="text-decoration:none;color:inherit"><div class="n">${rap.length}</div><div class="l">${rap.length > 1 ? "clients" : "client"} à rappeler</div></a>
    <div class="kpi"><div class="n">${jour.length}</div><div class="l">${jour.length > 1 ? "interventions" : "intervention"} aujourd’hui</div></div>
    <a class="kpi bien" href="#suivi" style="text-decoration:none;color:inherit"><div class="n">${esc(eur(aFacturer))}</div><div class="l">à facturer</div></a></div>`;

  if (!rap.length && !jour.length && !S.clients.length) {
    h += `<div class="carte vide">${ic("users")}<b>Rien pour l’instant</b>Ajoutez vos clients avec la date du dernier passage : l’app vous dira qui rappeler, et quand.
      <div class="actions"><a class="btn p" href="#clients" data-nouveau-client>${ic("plus")}Ajouter un client</a><a class="btn" href="#import">Importer un fichier</a><button class="btn" data-g="demo">Voir un exemple</button></div></div></section>`;
    z.innerHTML = h; brancher(z); return;
  }

  h += `<div class="section-t" id="rappels"><h2>Clients à rappeler</h2><span>${rap.length ? "par urgence" : ""}</span></div>`;
  h += rap.length ? rap.map((l) => {
    const c = l.client, e = l.equipement;
    return `<article class="carte">
      <div class="ligne1"><a class="nom" href="#client/${esc(c.id)}">${esc(c.nom)}</a><span class="tag ${l.statut}">${ic("clock")}${esc(etiquette(l.jours))}</span>${reponseClient(l)}</div>
      <p class="detail">${esc(c.commune || "")}${c.commune ? " · " : ""}${esc(e.prestation || e.type || "Entretien")}<br>
        Dernier passage : ${esc(fLong(e.derniereIntervention))} · échéance ${esc(fCourt(l.echeance))}<br>
        ${c.tel ? `Tél. ${esc(c.tel)}${c.telInvalide ? " <b style=\"color:var(--red)\">(numéro signalé invalide)</b>" : ""}` : "Pas de téléphone"}</p>
      <div class="actions grille">
        ${c.tel ? `<a class="btn s f" href="${esc(telHref(c.tel))}" data-appel="${esc(e.id)}">${ic("phone")}Appeler</a>
          <a class="btn s f" href="${esc(smsHref(c.tel, texteSmsRappel(l)))}" data-sms="${esc(e.id)}">${ic("msg")}SMS</a>` : `<a class="btn s f" href="#client/${esc(c.id)}">${ic("pen")}Ajouter un numéro</a>`}
        <button class="btn s p f" data-rdv="${esc(e.id)}">${ic("cal")}Rendez-vous pris</button>
        <button class="btn s f" data-report="${esc(e.id)}">${ic("clock")}Reporter</button>
      </div></article>`;
  }).join("") : `<div class="carte vide" style="padding:18px">${ic("check")}<b>Personne à rappeler</b>Aucune échéance dans les ${esc(reglages().delaiAffichage)} prochains jours sans rendez-vous.</div>`;

  h += `<div class="section-t"><h2>Tournée du jour</h2><span>${faites} / ${jour.length} faite${faites > 1 ? "s" : ""}</span></div>
    <div class="progress" aria-hidden="true"><i style="width:${jour.length ? (faites / jour.length) * 100 : 0}%"></i></div>`;
  h += jour.length ? grouperParCommune(jour, (i) => clientDe(i.clientId)?.commune).map((g) =>
    `<div class="commune">${ic("pin")}${esc(g.commune)}</div>` + g.items.map((i) => carteIntervention(i)).join("")).join("")
    : `<div class="carte vide" style="padding:18px">Aucune intervention aujourd’hui.<div class="actions"><button class="btn s" data-nouvelle-int>${ic("plus")}Ajouter une intervention</button></div></div>`;

  const dem = interventionsDu(addDays(t, 1));
  if (dem.length) h += `<div class="section-t"><h2>Demain</h2><span>${pl(dem.length, "intervention")}</span></div>` + dem.map((i) => carteIntervention(i, { actions: false })).join("");
  z.innerHTML = h + "</section>";
  brancher(z);
}

function brancher(z) {
  z.querySelector("[data-scroll]")?.addEventListener("click", (e) => { e.preventDefault(); document.getElementById("rappels")?.scrollIntoView({ behavior: "smooth" }); });
  z.querySelector("[data-nouvelle-int]")?.addEventListener("click", () => formIntervention({ date: today() }));
  z.querySelector("[data-nouveau-client]")?.addEventListener("click", () => setTimeout(() => import("./clients.js").then((m) => m.formClient()), 50));
  const ligne = (eqId) => aRappeler().find((l) => l.equipement.id === eqId);
  z.querySelectorAll("[data-appel]").forEach((a) => a.addEventListener("click", () => {
    const l = ligne(a.dataset.appel); if (!l) return;
    // L'appel s'ouvre ; au retour dans l'app, on propose de noter le résultat.
    setTimeout(() => resultatAppel(l), 600);
  }));
  z.querySelectorAll("[data-sms]").forEach((a) => a.addEventListener("click", () => {
    const l = ligne(a.dataset.sms); if (!l) return;
    enregistrer("rappels", { canal: "sms_manuel", clientId: l.client.id, equipementId: l.equipement.id, echeance: l.echeance, etat: "envoye", le: today() }, { journal: "sms_manuel" });
  }));
  z.querySelectorAll("[data-rdv]").forEach((b) => b.addEventListener("click", () => {
    const l = ligne(b.dataset.rdv); if (l) formIntervention({ clientId: l.client.id, equipementId: l.equipement.id, source: "rappel" });
  }));
  z.querySelectorAll("[data-report]").forEach((b) => b.addEventListener("click", () => { const l = ligne(b.dataset.report); if (l) reporter(l); }));
}

export function resultatAppel(l) {
  const f = feuille(`<h2>Résultat de l’appel</h2><p class="sous">${esc(l.client.nom)} · ${esc(l.equipement.prestation || "entretien")}</p>
    <div class="pile">
      <button class="btn p g" data-r="rdv">${ic("cal")}Rendez-vous pris</button>
      <button class="btn g" data-r="plus_tard">${ic("clock")}À rappeler plus tard</button>
      <button class="btn g" data-r="refus">Refus pour cette échéance</button>
      <button class="btn g" data-r="invalide">Numéro invalide</button>
      <button class="lien" data-r="rien">Pas de réponse, ne rien noter</button>
    </div>`);
  f.querySelectorAll("[data-r]").forEach((b) => b.addEventListener("click", () => {
    const r = b.dataset.r;
    const noter = (reponse) => enregistrer("rappels", { canal: "appel", clientId: l.client.id, equipementId: l.equipement.id, echeance: l.echeance, reponse, etat: "note", le: today() });
    if (r === "rdv") return formIntervention({ clientId: l.client.id, equipementId: l.equipement.id, source: "rappel" });
    if (r === "plus_tard") { noter("plus_tard"); return reporter(l); }
    if (r === "refus") {
      noter("refus");
      modifier("equipements", l.equipement.id, { refusEcheance: l.echeance }, { journal: "rappel_refuse" });
      fermer(); toast(`${l.client.nom} retiré des rappels pour cette échéance.`);
    }
    if (r === "invalide") {
      noter("numero_invalide");
      modifier("clients", l.client.id, { telInvalide: true }, { journal: "numero_invalide" });
      fermer(); toast("Numéro signalé invalide. Corrigez-le dans la fiche client.");
    }
    if (r === "rien") fermer();
  }));
}

export function reporter(l) {
  const f = feuille(`<h2>Reporter le rappel</h2><p class="sous">${esc(l.client.nom)} disparaît de la liste jusqu’à la nouvelle date. L’historique est conservé.</p>
    <form class="form" id="f-rep">
      <div class="choix">${[["Dans 1 semaine", 7], ["Dans 2 semaines", 14], ["Dans 1 mois", 30]].map(([t, n]) => `<button type="button" class="btn s" data-j="${n}">${t}</button>`).join("")}</div>
      <label>Nouvelle date de rappel<input class="champ" type="date" id="rp-date" required value="${esc(addDays(today(), 7))}" min="${esc(addDays(today(), 1))}"></label>
      <label>Raison<select class="champ" id="rp-raison"><option>Client absent</option><option>Rappeler plus tard à sa demande</option><option>Pas de réponse</option><option>Travaux en cours chez le client</option><option>Autre</option></select></label>
      <label>Précision (facultatif)<input class="champ" id="rp-note"></label>
      <button class="btn p g" type="submit">${ic("check")}Reporter</button>
    </form>`);
  f.querySelectorAll("[data-j]").forEach((b) => b.addEventListener("click", () => { f.querySelector("#rp-date").value = addDays(today(), Number(b.dataset.j)); }));
  f.querySelector("#f-rep").addEventListener("submit", (e) => {
    e.preventDefault();
    const au = f.querySelector("#rp-date").value;
    if (!au || au <= today()) return toast("Choisissez une date à venir.", true);
    const raison = f.querySelector("#rp-raison").value + (f.querySelector("#rp-note").value.trim() ? " — " + f.querySelector("#rp-note").value.trim() : "");
    const reports = [...(l.equipement.reports || []), { le: today(), au, raison, echeance: l.echeance }];
    modifier("equipements", l.equipement.id, { reportAu: au, reportRaison: raison, reports }, { journal: "rappel_reporte" });
    enregistrer("rappels", { canal: "report", clientId: l.client.id, equipementId: l.equipement.id, echeance: l.echeance, reponse: raison, etat: "note", le: today(), au });
    fermer(); toast(`Rappel de ${l.client.nom} reporté au ${fLong(au)}.`);
  });
}
export { tracer, nouvelId };
