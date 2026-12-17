import { S } from "../store.js";
import { esc, ic, eur, pl, cap } from "./kit.js";
import { interventionsDu, clientDe } from "./donnees.js";
import { carteIntervention } from "./aujourdhui.js";
import { formIntervention } from "./intervention-form.js";
import { grouperParCommune } from "../domain/planning.js";
import { today, addDays, lundi, fDate, fHeure, parse } from "../domain/dates.js";
import { itineraire, adresseComplete } from "./kit.js";

let vue = "jour", jour = today();

export function vuePlanning(z) {
  const t = today();
  const l = interventionsDu(jour);
  const total = l.reduce((s, i) => s + (Number(i.montant) || 0), 0);
  let h = `<section><div style="display:flex;align-items:flex-start;gap:10px"><div style="flex:1"><h1 class="titre">Planning</h1></div>
    <button class="btn p s" data-nouveau>${ic("plus")}Intervention</button></div>
    <div class="onglets" role="group" aria-label="Vue"><button class="btn" data-v="jour" aria-pressed="${vue === "jour"}">Jour</button><button class="btn" data-v="semaine" aria-pressed="${vue === "semaine"}">Semaine</button>${jour !== t ? `<button class="btn" data-auj>Aujourd’hui</button>` : ""}</div>`;
  const l0 = lundi(jour);
  h += `<div class="nav-j"><button class="btn s" data-dec="${vue === "jour" ? -1 : -7}" aria-label="Précédent">${ic("chevl")}</button>
    <span class="titre-j">${vue === "jour" ? esc(cap(fDate(jour))) : "Semaine du " + esc(fDate(l0, { day: "numeric", month: "long" }))}</span>
    <button class="btn s" data-dec="${vue === "jour" ? 1 : 7}" aria-label="Suivant">${ic("chev")}</button></div>`;
  h += `<div class="semaine">${Array.from({ length: 7 }, (_, k) => {
    const d = addDays(l0, k), n = interventionsDu(d).length;
    return `<button class="jour-s${d === t ? " auj" : ""}" data-j="${d}" aria-pressed="${d === jour && vue === "jour"}" aria-label="${esc(fDate(d))}, ${pl(n, "intervention")}"><small>${esc(fDate(d, { weekday: "short" }).replace(".", ""))}</small><b>${parse(d).getDate()}</b>${n ? `<i>${n}</i>` : ""}</button>`;
  }).join("")}</div>`;

  if (vue === "jour") {
    const restantes = l.filter((i) => i.etat !== "faite").map((i) => adresseComplete(clientDe(i.clientId) || {})).filter(Boolean);
    h += `<p class="sous">${pl(l.length, "intervention")} · ${esc(eur(total))}</p>`;
    h += l.length ? grouperParCommune(l, (i) => clientDe(i.clientId)?.commune).map((g) => `<div class="commune">${ic("pin")}${esc(g.commune)} · ${g.items.length}</div>` +
      g.items.map((i) => carteIntervention(i).replace('<div class="actions">', `<div class="actions">${i.etat !== "faite" ? `<button class="btn s" data-modif="${esc(i.id)}">${ic("cal")}Déplacer</button>` : ""}`)).join("")).join("")
      : `<div class="vide">${ic("cal")}<b>Journée libre</b>Planifiez un client depuis Aujourd’hui ou ajoutez une intervention.</div>`;
    if (restantes.length > 1) {
      const url = "https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=" + encodeURIComponent(restantes.at(-1)) + "&waypoints=" + encodeURIComponent(restantes.slice(0, -1).join("|"));
      h += `<a class="btn l" href="${esc(url)}" target="_blank" rel="noopener">${ic("route")}Itinéraire de la tournée (${restantes.length} arrêts)</a>`;
    } else if (restantes.length === 1) h += `<a class="btn l" href="${esc(itineraire(restantes[0]))}" target="_blank" rel="noopener">${ic("route")}Itinéraire</a>`;
  } else {
    for (let k = 0; k < 7; k++) {
      const d = addDays(l0, k), li = interventionsDu(d);
      h += `<div class="section-t"><h2>${esc(cap(fDate(d)))}</h2><span>${li.length ? pl(li.length, "intervention") : "libre"}</span></div>`;
      if (li.length) h += grouperParCommune(li, (i) => clientDe(i.clientId)?.commune).map((g) => `<div class="commune">${ic("pin")}${esc(g.commune)}</div>` + g.items.map((i) => {
        const c = clientDe(i.clientId) || { nom: "?" };
        return `<button class="carte" data-modif="${esc(i.id)}" style="display:block;width:100%;text-align:left;padding:11px 14px"><div class="ligne1"><span class="heure" style="font-size:1.1rem">${esc(fHeure(i.heure))}</span><span class="nom">${esc(c.nom)}</span>${i.etat === "faite" ? `<span class="tag ok">Faite</span>` : ""}<span class="prix">${i.montant ? esc(eur(i.montant)) : ""}</span></div><p class="detail">${esc(i.prestation || "")}</p></button>`;
      }).join("")).join("");
    }
  }
  z.innerHTML = h + "</section>";
  z.querySelectorAll("[data-v]").forEach((b) => b.addEventListener("click", () => { vue = b.dataset.v; vuePlanning(z); }));
  z.querySelector("[data-auj]")?.addEventListener("click", () => { jour = today(); vuePlanning(z); });
  z.querySelectorAll("[data-dec]").forEach((b) => b.addEventListener("click", () => { jour = addDays(jour, Number(b.dataset.dec)); vuePlanning(z); }));
  z.querySelectorAll("[data-j]").forEach((b) => b.addEventListener("click", () => { jour = b.dataset.j; vue = "jour"; vuePlanning(z); }));
  z.querySelector("[data-nouveau]").addEventListener("click", () => formIntervention({ date: jour }));
  z.querySelectorAll("[data-modif]").forEach((b) => b.addEventListener("click", () => {
    const i = S.interventions.find((x) => x.id === b.dataset.modif);
    if (i?.etat === "faite") location.hash = "bon/" + i.id; else formIntervention({ id: b.dataset.modif });
  }));
}
