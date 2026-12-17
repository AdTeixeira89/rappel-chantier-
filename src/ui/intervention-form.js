// Création / modification / déplacement d'une intervention, partagé par Aujourd'hui, Clients et Planning.
import { S, enregistrer, modifier, supprimer, tracer, nouvelId } from "../store.js";
import { esc, ic, feuille, fermer, toast, confirmer, eur, nombre, smsHref, adresseComplete } from "./kit.js";
import { M, clientDe, equipementsDe, interventionsDu, reglages, artisanNom } from "./donnees.js";
import { chevauchements } from "../domain/planning.js";
import { addDays, today, fDate, fHeure, fLong } from "../domain/dates.js";
import { remplir } from "../domain/rappels.js";
import { cap } from "./kit.js";

const CRENEAUX = ["08:00", "09:30", "11:00", "14:00", "15:30", "17:00"];

export function formIntervention({ id, clientId, equipementId, date, heure, source } = {}) {
  const ex = id ? S.interventions.find((i) => i.id === id) : null;
  const r = ex ? { ...ex } : { clientId: clientId || "", equipementId: equipementId || "", date: date || (clientId ? addDays(today(), 1) : today()), heure: heure || "", duree: 60, etat: "prevue" };
  if (!S.clients.length) {
    feuille(`<h2>Ajoutez d’abord un client</h2><p class="sous">Une intervention est toujours liée à un client.</p><a class="btn p g" href="#clients" data-ferme>${ic("plus")}Aller aux clients</a>`);
    return;
  }
  const m = M();
  const clients = [...S.clients].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const c0 = clientDe(r.clientId);
  const f = feuille(`<h2>${ex ? "Modifier l’intervention" : c0 ? "Rendez-vous avec " + esc(c0.nom) : "Nouvelle intervention"}</h2>
    <p class="sous">${ex ? "Changer la date ou l’heure déplace l’intervention." : "Client, prestation, date et créneau."}</p>
    <form class="form" id="f-int" novalidate>
      <label>Client<select class="champ" id="fi-client" required><option value="">— Choisir —</option>${clients.map((c) => `<option value="${esc(c.id)}"${c.id === r.clientId ? " selected" : ""}>${esc(c.nom)}${c.commune ? " · " + esc(c.commune) : ""}</option>`).join("")}</select></label>
      <label>Équipement<select class="champ" id="fi-eq"></select></label>
      <label>Prestation<input class="champ" id="fi-presta" list="dl-presta" value="${esc(r.prestation || "")}" autocomplete="off"></label>
      <datalist id="dl-presta">${m.prestations.map((p) => `<option value="${esc(p)}">`).join("")}</datalist>
      <div class="deux"><label>Date<input class="champ" id="fi-date" type="date" required value="${esc(r.date)}"></label>
        <label>Heure<input class="champ" id="fi-heure" type="time" required value="${esc(r.heure)}"></label></div>
      <div class="champ-l">Créneaux<div class="choix" id="fi-creneaux"></div></div>
      <div class="deux"><label>Durée (min)<input class="champ" id="fi-duree" type="number" inputmode="numeric" min="15" step="15" value="${esc(r.duree || 60)}"></label>
        <label>Montant (€)<input class="champ" id="fi-montant" type="text" inputmode="decimal" value="${esc(r.montant ?? "")}"></label></div>
      <p class="sous" id="fi-adresse" style="margin:0"></p>
      <label>Remarques<textarea class="champ" id="fi-rem" placeholder="Code portail, accès, matériel à prévoir…">${esc(r.remarques || "")}</textarea></label>
      <div id="fi-alerte"></div>
      <button class="btn p g" type="submit">${ic("check")}${ex ? "Enregistrer" : "Confirmer le rendez-vous"}</button>
      ${ex ? `<button class="btn l danger" type="button" id="fi-annuler">Annuler cette intervention</button>` : ""}
    </form>`);
  const $f = (s) => f.querySelector(s);
  const remplirEq = () => {
    const eqs = equipementsDe($f("#fi-client").value);
    $f("#fi-eq").innerHTML = `<option value="">Aucun en particulier</option>` + eqs.map((e) => `<option value="${esc(e.id)}"${e.id === r.equipementId ? " selected" : ""}>${esc([e.type, e.marque, e.emplacement].filter(Boolean).join(" · "))}</option>`).join("");
    if (!r.equipementId && eqs.length === 1) $f("#fi-eq").value = eqs[0].id;
    const c = clientDe($f("#fi-client").value);
    $f("#fi-adresse").innerHTML = c ? `${ic("pin")} ${esc(adresseComplete(c) || "Adresse non renseignée dans la fiche")}` : "";
    const e = eqs.find((x) => x.id === $f("#fi-eq").value);
    if (!$f("#fi-presta").value && e?.prestation) $f("#fi-presta").value = e.prestation;
    if (!$f("#fi-montant").value && e?.tarif) $f("#fi-montant").value = e.tarif;
  };
  const candidat = () => ({ id: ex?.id, date: $f("#fi-date").value, heure: $f("#fi-heure").value, duree: nombre($f("#fi-duree").value) || 60 });
  const rafraichir = () => {
    const d = $f("#fi-date").value;
    const occupes = interventionsDu(d).filter((i) => i.id !== ex?.id);
    $f("#fi-creneaux").innerHTML = CRENEAUX.map((h) => {
      const pris = chevauchements(occupes, { date: d, heure: h, duree: nombre($f("#fi-duree").value) || 60 }).length > 0;
      return `<button type="button" class="btn s" data-h="${h}" aria-pressed="${$f("#fi-heure").value === h}"${pris ? ` style="opacity:.55"` : ""}>${fHeure(h)}${pris ? " · occupé" : ""}</button>`;
    }).join("");
    const conflits = chevauchements(occupes, candidat());
    $f("#fi-alerte").innerHTML = conflits.length ? `<div class="bandeau err" role="alert">Chevauchement avec ${conflits.map((i) => esc(clientDe(i.clientId)?.nom || "un client") + " à " + fHeure(i.heure)).join(", ")}.</div>` : "";
  };
  remplirEq(); rafraichir();
  $f("#fi-client").addEventListener("change", () => { r.equipementId = ""; $f("#fi-presta").value = ""; $f("#fi-montant").value = ""; remplirEq(); });
  $f("#fi-eq").addEventListener("change", () => { const e = equipementsDe($f("#fi-client").value).find((x) => x.id === $f("#fi-eq").value); if (e?.prestation) $f("#fi-presta").value = e.prestation; });
  ["#fi-date", "#fi-heure", "#fi-duree"].forEach((s) => $f(s).addEventListener("input", rafraichir));
  $f("#fi-creneaux").addEventListener("click", (e) => { const b = e.target.closest("[data-h]"); if (b) { $f("#fi-heure").value = b.dataset.h; rafraichir(); } });
  $f("#fi-annuler")?.addEventListener("click", async () => {
    if (!(await confirmer({ titre: "Annuler l’intervention ?", texte: "Elle restera visible dans l’historique comme annulée. Le client reviendra dans les rappels si son échéance approche.", ok: "Oui, annuler", danger: true }))) return;
    modifier("interventions", ex.id, { etat: "annulee" }, { journal: "intervention_annulee" });
    toast("Intervention annulée.");
  });
  $f("#f-int").addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = {
      clientId: $f("#fi-client").value, equipementId: $f("#fi-eq").value, prestation: $f("#fi-presta").value.trim(),
      date: $f("#fi-date").value, heure: $f("#fi-heure").value, duree: nombre($f("#fi-duree").value) || 60,
      montant: nombre($f("#fi-montant").value), remarques: $f("#fi-rem").value.trim(),
    };
    if (!d.clientId) return toast("Choisissez un client.", true);
    if (!d.date || !d.heure) return toast("Indiquez la date et l’heure.", true);
    const conflits = chevauchements(interventionsDu(d.date).filter((i) => i.id !== ex?.id), { ...d, id: ex?.id });
    if (conflits.length && !(await confirmer({ titre: "Créneau déjà occupé", texte: "Deux interventions se chevauchent. Enregistrer quand même ?", ok: "Enregistrer quand même" }))) return formIntervention({ id, clientId: d.clientId, equipementId: d.equipementId, date: d.date, heure: d.heure, source });
    if (ex && (ex.date !== d.date || ex.heure !== d.heure)) {
      const ok = await confirmer({ titre: "Déplacer l’intervention ?", texte: `Du ${fDate(ex.date)} à ${fHeure(ex.heure)} vers le ${fDate(d.date)} à ${fHeure(d.heure)}.`, ok: "Déplacer" });
      if (!ok) return;
    }
    if (ex) {
      modifier("interventions", ex.id, d, { journal: ex.date !== d.date || ex.heure !== d.heure ? "intervention_deplacee" : "intervention_modifiee" });
      fermer(); toast("Intervention mise à jour.");
      return;
    }
    const nid = enregistrer("interventions", { ...d, etat: "prevue", facturation: "a_facturer", source: source || "" }, { journal: "intervention_creee" });
    if (source === "rappel") enregistrer("rappels", { id: nouvelId("rappels"), canal: "appel", clientId: d.clientId, equipementId: d.equipementId, reponse: "rdv_pris", etat: "clos", le: today(), interventionId: nid });
    const c = clientDe(d.clientId);
    const r2 = reglages();
    const sms = remplir(r2.modeleConfirm, { artisan: artisanNom(), entreprise: S.profil?.entreprise || "", client: c.nom, prestation: d.prestation || "votre entretien", date: fDate(d.date), heure: fHeure(d.heure) });
    feuille(`<div class="centre"><span class="rond-ok">${ic("cal")}</span><h2>Rendez-vous pris</h2>
      <p class="sous">${esc(c.nom)} · ${esc(cap(fDate(d.date)))} à ${esc(fHeure(d.heure))}${d.montant ? " · " + esc(eur(d.montant)) : ""}</p>
      <div class="pile">${c.tel && !c.telInvalide ? `<a class="btn p g" href="${esc(smsHref(c.tel, sms))}" data-ferme>${ic("msg")}Envoyer le SMS de confirmation</a>` : ""}
      <button class="btn g" data-ferme>Terminé</button></div></div>`);
  });
}

// Fermer la feuille depuis un lien ou un bouton marqué data-ferme.
document.addEventListener("click", (e) => { if (e.target.closest("[data-ferme]")) setTimeout(fermer, 50); });
export { fLong };
