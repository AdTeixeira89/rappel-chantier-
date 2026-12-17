import { S, modifier } from "../store.js";
import { esc, ic, eur, eur2, cap, pl, toast, partagerOuTelecharger } from "./kit.js";
import { clientDe } from "./donnees.js";
import { totauxMois, filtrer, etapeSuivante, ETATS_FACTURATION, exportCSV, montant } from "../domain/suivi.js";
import { today, addMonths, parse, fCourt } from "../domain/dates.js";

let mois = today().slice(0, 7), vue = "a_facturer";
const libMois = (m) => cap(parse(m + "-01").toLocaleDateString("fr-FR", { month: "long", year: "numeric" }));

export function vueSuivi(z) {
  const tot = totauxMois(S.interventions, mois);
  const liste = filtrer(S.interventions, vue, mois).sort((a, b) => b.date.localeCompare(a.date));
  const ms = Array.from({ length: 6 }, (_, k) => addMonths(mois + "-01", k - 5).slice(0, 7));
  const ca = ms.map((m) => totauxMois(S.interventions, m).montantRealise), max = Math.max(...ca, 1);
  z.innerHTML = `<section><h1 class="titre">Suivi</h1>
    <div class="nav-j"><button class="btn s" data-m="-1" aria-label="Mois précédent">${ic("chevl")}</button><span class="titre-j">${esc(libMois(mois))}</span><button class="btn s" data-m="1" aria-label="Mois suivant">${ic("chev")}</button></div>
    <div class="kpis" style="grid-template-columns:repeat(2,minmax(0,1fr))">
      <div class="kpi"><div class="n">${tot.realisees}</div><div class="l">interventions réalisées · ${esc(eur(tot.montantRealise))}</div></div>
      <div class="kpi alerte"><div class="n">${esc(eur(tot.resteAFacturer))}</div><div class="l">reste à facturer</div></div>
      <div class="kpi"><div class="n">${esc(eur(tot.facture))}</div><div class="l">facturé</div></div>
      <div class="kpi bien"><div class="n">${esc(eur(tot.encaisse))}</div><div class="l">encaissé</div></div></div>
    <div class="onglets" role="group" aria-label="État">${[["fait", "Fait"], ["a_facturer", "À facturer"], ["paye", "Payé"]].map(([v, t]) => `<button class="btn" data-v="${v}" aria-pressed="${vue === v}">${t}</button>`).join("")}</div>
    ${liste.length ? liste.map((i) => {
      const c = clientDe(i.clientId) || { nom: "Client supprimé" }, f = i.facturation || "a_facturer";
      return `<article class="carte"><div class="ligne1"><span class="nom">${esc(c.nom)}</span><span class="tag ${f}">${esc(ETATS_FACTURATION[f])}</span><span class="prix">${esc(eur2(montant(i)))}</span></div>
        <p class="detail">${esc(fCourt(i.date))} · ${esc(i.prestation || "")}${c.commune ? " · " + esc(c.commune) : ""}</p>
        <div class="actions"><a class="btn s" href="#bon/${esc(i.id)}">${ic("file")}Bon</a>
        ${f !== "paye" ? `<button class="btn s p f" data-etape="${esc(i.id)}">${f === "facture" ? "Marquer payé" : "Marquer facturé"}</button>` : `<button class="btn s f" data-retour="${esc(i.id)}">Annuler « payé »</button>`}</div></article>`;
    }).join("") : `<div class="vide">${ic("check")}<b>Rien ici</b>${vue === "a_facturer" ? "Tout est facturé et encaissé pour ce mois." : "Aucune intervention dans cet état ce mois-ci."}</div>`}
    <div class="section-t"><h2>Export pour la facturation ou le comptable</h2></div>
    <div class="actions" style="margin-top:0"><button class="btn f" data-x="csv">${ic("file")}CSV du mois</button><button class="btn f" data-x="pdf">${ic("file")}PDF du mois</button></div>
    <div class="carte" style="margin-top:16px"><div class="section-t" style="margin-top:0"><h2>Montant réalisé</h2><span>6 mois</span></div>
      <div class="barres" role="img" aria-label="Montant réalisé par mois">${ca.map((v, k) => `<div class="col${k === 5 ? " act" : ""}"><span class="v">${esc(Math.round(v).toLocaleString("fr-FR"))}</span><div class="b" style="height:${(v / max) * 90}%"></div><small>${esc(parse(ms[k] + "-01").toLocaleDateString("fr-FR", { month: "short" }))}</small></div>`).join("")}</div></div>
    <p class="sous" style="margin-top:12px">Suivi simple, sans comptabilité ni TVA : à reporter dans votre outil de facturation.</p></section>`;
  z.querySelectorAll("[data-m]").forEach((b) => b.addEventListener("click", () => { mois = addMonths(mois + "-01", Number(b.dataset.m)).slice(0, 7); vueSuivi(z); }));
  z.querySelectorAll("[data-v]").forEach((b) => b.addEventListener("click", () => { vue = b.dataset.v; vueSuivi(z); }));
  z.querySelectorAll("[data-etape]").forEach((b) => b.addEventListener("click", () => {
    const i = S.interventions.find((x) => x.id === b.dataset.etape); if (!i) return;
    const n = etapeSuivante(i.facturation);
    modifier("interventions", i.id, { facturation: n, ...(n === "paye" ? { payeLe: today(), paiementRecu: true } : { factureLe: today() }) }, { journal: "facturation_" + n });
    toast(n === "paye" ? "Marqué payé." : "Marqué facturé.");
  }));
  z.querySelectorAll("[data-retour]").forEach((b) => b.addEventListener("click", () => modifier("interventions", b.dataset.retour, { facturation: "facture", paiementRecu: false }, { journal: "facturation_corrigee" })));
  z.querySelectorAll("[data-x]").forEach((b) => b.addEventListener("click", () => exporter(b.dataset.x)));
}

async function exporter(type) {
  const l = filtrer(S.interventions, "fait", mois);
  if (!l.length) return toast("Aucune intervention réalisée ce mois-ci.", true);
  if (type === "csv") {
    await partagerOuTelecharger(new Blob([exportCSV(l, clientDe)], { type: "text/csv;charset=utf-8" }), `Interventions ${mois}.csv`);
    return;
  }
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" }), net = (s) => String(s ?? "").replace(/[\u202f\u00a0]/g, " ").replace(/[’]/g, "'");
  const t = totauxMois(S.interventions, mois);
  doc.setFont("helvetica", "bold"); doc.setFontSize(15); doc.text(net(`Interventions - ${libMois(mois)}`), 16, 18);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10);
  doc.text(net(`${S.profil?.entreprise || S.profil?.nom || ""}`), 16, 24);
  let y = 34;
  const col = [16, 40, 98, 150, 194];
  doc.setFont("helvetica", "bold"); ["Date", "Client", "Prestation", "État", "Montant"].forEach((h, k) => doc.text(h, col[k], y, k === 4 ? { align: "right" } : {})); y += 6;
  doc.setFont("helvetica", "normal");
  for (const i of [...l].sort((a, b) => a.date.localeCompare(b.date))) {
    if (y > 280) { doc.addPage(); y = 18; }
    const c = clientDe(i.clientId) || {};
    doc.text(net(i.date), col[0], y); doc.text(net(doc.splitTextToSize(net(c.nom || ""), 56)[0]), col[1], y);
    doc.text(net(doc.splitTextToSize(net(i.prestation || ""), 50)[0]), col[2], y); doc.text(net(ETATS_FACTURATION[i.facturation || "a_facturer"]), col[3], y);
    doc.text(net(eur2(montant(i))), col[4], y, { align: "right" }); y += 5.5;
  }
  y += 6; doc.setFont("helvetica", "bold");
  [["Réalisé", t.montantRealise], ["Facturé", t.facture], ["Encaissé", t.encaisse], ["Reste à facturer", t.resteAFacturer]].forEach(([k, v]) => { doc.text(net(k), 130, y); doc.text(net(eur2(v)), 194, y, { align: "right" }); y += 5.5; });
  await partagerOuTelecharger(doc.output("blob"), `Interventions ${mois}.pdf`);
}
export { pl };
