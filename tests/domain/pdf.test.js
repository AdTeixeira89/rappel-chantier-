import { describe, it, expect } from "vitest";
import { construireBon, nomFichierBon } from "../../src/domain/pdf.js";

// Petit PNG 1×1 en guise de signature.
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

describe("PDF du bon d'intervention", () => {
  const donnees = {
    sansCompression: true,
    artisan: { nom: "Karim Exemple", entreprise: "Ramonage Exemple", tel: "06 00 00 00 01" },
    client: { nom: "Mme Fabre", adresse: "4 impasse des Oliviers", codePostal: "82710", commune: "Bressols" },
    equipement: { type: "Insert bois", marque: "Godin", annee: "2015" },
    intervention: {
      id: "abc12345", date: "2026-12-15", heure: "08:00", prestation: "Ramonage conduit de cheminée", montant: 75,
      controle: [{ libelle: "Conduit ramoné", ok: true }, { libelle: "Anomalies signalées", ok: false }],
      compteRendu: "Conduit en bon état.", paiement: "CB", paiementRecu: true, prochaineEcheance: "2027-12-15", signeLe: "2026-12-15",
    },
    attestation: "Certificat de ramonage",
    signature: PNG,
  };
  const texte = construireBon(donnees).output();

  it("contient le client, l'équipement, la date, le montant et l'échéance", () => {
    for (const t of ["Mme Fabre", "Bressols", "Insert bois", "Godin", "15 d", "2026", "75,00 EUR", "Certificat de ramonage", "Conduit ramon", "2027"]) {
      expect(texte, t).toContain(t);
    }
  });
  it("intègre la signature en image", () => {
    expect(texte).toMatch(/\/Subtype \/Image/);
    expect(texte).toContain("Sign");
  });
  it("donne un nom de fichier propre", () => {
    expect(nomFichierBon(donnees.intervention, { nom: "Mme O'Fabre & fils" })).toBe("Bon 2026-12-15 Mme OFabre fils.pdf");
  });
});
