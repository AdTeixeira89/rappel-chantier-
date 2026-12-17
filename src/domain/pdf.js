// Génération du bon d'intervention / attestation en PDF (A4), à partir de données simples.
// Aucune dépendance à l'interface : testable hors navigateur.
import { jsPDF } from "jspdf";

const net = (s) => String(s ?? "").replace(/[\u202f\u00a0]/g, " ").replace(/[’‘]/g, "'").replace(/[“”«»]/g, '"').replace(/[–—]/g, "-").replace(/…/g, "...");
const dateFr = (s) => {
  if (!s) return "-";
  const [y, m, d] = String(s).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
};
const euros = (n) => net((Number(n) || 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })) + " EUR";

/**
 * @param {object} d { artisan, client, equipement, intervention, attestation, metierNom, signature (dataURL png), photos [{data, legende}] }
 * @returns {jsPDF}
 */
export function construireBon(d) {
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: !d.sansCompression });
  const W = 210, M = 16, L = W - 2 * M;
  let y = 18;
  const orange = [217, 78, 20], gris = [79, 95, 103], encre = [23, 34, 43];
  const texte = (t, x, yy, o = {}) => doc.text(net(t), x, yy, o);
  const ligne = (label, valeur) => {
    doc.setFont("helvetica", "bold"); doc.setTextColor(...gris); texte(label, M, y);
    doc.setFont("helvetica", "normal"); doc.setTextColor(...encre);
    const l = doc.splitTextToSize(net(valeur || "-"), L - 48);
    doc.text(l, M + 48, y); y += 5.6 * Math.max(1, l.length);
  };
  const titre = (t) => {
    if (y > 260) { doc.addPage(); y = 18; }
    y += 4; doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...orange); texte(t.toUpperCase(), M, y);
    doc.setDrawColor(...orange); doc.setLineWidth(0.4); doc.line(M, y + 1.6, W - M, y + 1.6); y += 8; doc.setFontSize(10.5);
  };
  const { artisan = {}, client = {}, equipement = {}, intervention: i = {} } = d;

  // En-tête artisan.
  doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.setTextColor(...encre);
  texte(artisan.entreprise || artisan.nom || "", M, y);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...gris);
  const coord = [artisan.entreprise ? artisan.nom : "", artisan.tel, artisan.email, artisan.siret ? "SIRET " + artisan.siret : "", artisan.adresse].filter(Boolean);
  coord.forEach((c, k) => texte(c, M, y + 5.5 + k * 4.6));
  doc.setFont("helvetica", "bold"); doc.setFontSize(16); doc.setTextColor(...orange);
  texte(d.attestation || "Bon d'intervention", W - M, y, { align: "right" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...gris);
  texte("N° " + (i.numero || String(i.id || "").slice(-8).toUpperCase()), W - M, y + 6, { align: "right" });
  texte("Intervention du " + dateFr(i.date) + (i.heure ? " à " + i.heure.replace(":", " h ") : ""), W - M, y + 11, { align: "right" });
  y += Math.max(20, 8 + coord.length * 4.6);
  doc.setFontSize(10.5);

  titre("Client");
  ligne("Nom", client.nom);
  ligne("Adresse", [client.adresse, [client.codePostal, client.commune].filter(Boolean).join(" ")].filter(Boolean).join(", "));
  if (client.tel) ligne("Téléphone", client.tel);

  titre("Équipement et prestation");
  ligne("Prestation", i.prestation);
  ligne("Équipement", [equipement.type, equipement.marque, equipement.modele, equipement.annee].filter(Boolean).join(" · ") || "-");
  if (equipement.emplacement) ligne("Emplacement", equipement.emplacement);

  titre("Contrôles réalisés");
  for (const c of i.controle || []) {
    doc.setFont("helvetica", "bold"); doc.setTextColor(...(c.ok ? [11, 110, 92] : gris)); texte(c.ok ? "[X]" : "[ ]", M, y);
    doc.setFont("helvetica", "normal"); doc.setTextColor(...encre); texte(c.libelle, M + 10, y); y += 5.6;
    if (y > 275) { doc.addPage(); y = 18; }
  }
  if (i.compteRendu) { titre("Compte rendu"); const l = doc.splitTextToSize(net(i.compteRendu), L); doc.text(l, M, y); y += 5.2 * l.length; }
  if (i.pieces) { titre("Pièces remplacées"); const l = doc.splitTextToSize(net(i.pieces), L); doc.text(l, M, y); y += 5.2 * l.length; }

  titre("Montant et échéance");
  ligne("Montant TTC", euros(i.montant));
  ligne("Paiement", [i.paiement, i.paiementRecu ? "reçu" : "prévu"].filter(Boolean).join(" - "));
  ligne("Prochaine échéance", dateFr(i.prochaineEcheance));

  const photos = (d.photos || []).filter((p) => p.data).slice(0, 4);
  if (photos.length) {
    titre("Photos");
    if (y > 225) { doc.addPage(); y = 18; }
    const t = (L - 3 * 4) / 4;
    photos.forEach((p, k) => {
      try { doc.addImage(p.data, "JPEG", M + k * (t + 4), y, t, t); } catch { /* image illisible : ignorée */ }
      doc.setFontSize(8.5); doc.setTextColor(...gris); texte(p.legende || "", M + k * (t + 4), y + t + 4); doc.setFontSize(10.5);
    });
    y += t + 9;
  }

  if (y > 230) { doc.addPage(); y = 18; }
  titre("Signature du client");
  if (d.signature) { try { doc.addImage(d.signature, "PNG", M, y, 70, 26); } catch { /* signature illisible */ } }
  doc.setTextColor(...gris); doc.setFontSize(9.5);
  texte(`Signé par ${client.nom || "le client"} le ${dateFr(i.signeLe || i.date)}`, M, y + 31);
  texte("Document établi avec Rappel Chantier.", W - M, 287, { align: "right" });
  return doc;
}

export { nomFichierBon } from "./noms.js";
