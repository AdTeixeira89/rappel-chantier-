import { describe, it, expect } from "vitest";
import { addMonths, dateDepuisTexte, lundi } from "../../src/domain/dates.js";
import { prochaineEcheance, clientsARappeler, majApresIntervention, statutClient } from "../../src/domain/echeances.js";
import { rappelsProgrammes, rappelId } from "../../src/domain/rappels.js";
import { lireCSV, devinerCorrespondance, preparerImport, normTel } from "../../src/domain/csv.js";
import { totauxMois, filtrer, exportCSV, etapeSuivante } from "../../src/domain/suivi.js";
import { chevauchements, grouperParCommune } from "../../src/domain/planning.js";

const J = "2026-12-15";
const cli = (id, o = {}) => ({ id, nom: "Client " + id, tel: "06 12 34 56 7" + id.length, email: id + "@ex.fr", commune: "Bressols", ...o });
const eq = (id, clientId, echeance, o = {}) => ({ id, clientId, prochaineEcheance: echeance, periodicite: 12, ...o });

describe("Dates", () => {
  it("ajoute des mois en gardant la fin de mois", () => {
    expect(addMonths("2025-01-31", 1)).toBe("2025-02-28");
    expect(addMonths("2024-02-29", 12)).toBe("2025-02-28");
    expect(addMonths("2025-12-15", 12)).toBe("2026-12-15");
  });
  it("lit les dates françaises et ISO, refuse les dates impossibles", () => {
    expect(dateDepuisTexte("15/12/2025")).toBe("2025-12-15");
    expect(dateDepuisTexte("5-3-25")).toBe("2025-03-05");
    expect(dateDepuisTexte("2025-12-15")).toBe("2025-12-15");
    expect(dateDepuisTexte("31/02/2025")).toBe("");
    expect(dateDepuisTexte("demain")).toBe("");
  });
  it("trouve le lundi de la semaine", () => expect(lundi("2026-12-17")).toBe("2026-12-14"));
});

describe("Calcul de la prochaine échéance après intervention", () => {
  it("ajoute la périodicité de l'équipement", () => {
    expect(prochaineEcheance("2026-12-15", 12)).toBe("2027-12-15");
    expect(prochaineEcheance("2026-12-15", 6)).toBe("2027-06-15");
    expect(prochaineEcheance("", 12)).toBe("");
  });
  it("prend la périodicité du métier si l'équipement n'en a pas, et efface report et refus", () => {
    const m = majApresIntervention({ id: "e", reportAu: "2027-01-01", refusEcheance: "2026-12-01" }, "2026-12-15", 12);
    expect(m).toEqual({ periodicite: 12, derniereIntervention: "2026-12-15", prochaineEcheance: "2027-12-15", reportAu: "", refusEcheance: "" });
  });
});

describe("Clients à rappeler", () => {
  const clients = [cli("a"), cli("b"), cli("c"), cli("d")];
  const equipements = [eq("ea", "a", "2026-11-27"), eq("eb", "b", "2026-12-20"), eq("ec", "c", "2027-06-01"), eq("ed", "d", "2026-12-01")];
  it("trie les retards d'abord puis les échéances proches, ignore les lointaines", () => {
    const l = clientsARappeler({ clients, equipements, jour: J, delai: 30 });
    expect(l.map((x) => x.client.id)).toEqual(["a", "d", "b"]);
    expect(l[0]).toMatchObject({ statut: "retard", jours: -18 });
    expect(l[2]).toMatchObject({ statut: "bientot", jours: 5 });
  });
  it("un rendez-vous pris retire le client des rappels", () => {
    const interventions = [{ id: "i1", clientId: "a", equipementId: "ea", date: "2026-12-18", etat: "prevue" }];
    const l = clientsARappeler({ clients, equipements, interventions, jour: J, delai: 30 });
    expect(l.map((x) => x.client.id)).not.toContain("a");
    expect(statutClient("a", equipements, J, 30, interventions)).toBe("rdv");
  });
  it("une intervention annulée ne retire pas le client", () => {
    const interventions = [{ id: "i1", clientId: "a", equipementId: "ea", date: "2026-12-18", etat: "annulee" }];
    expect(clientsARappeler({ clients, equipements, interventions, jour: J }).map((x) => x.client.id)).toContain("a");
  });
  it("un report masque le client jusqu'à la nouvelle date, sans perdre l'échéance", () => {
    const eqs = [eq("ea", "a", "2026-11-27", { reportAu: "2027-01-05", reports: [{ au: "2027-01-05", raison: "Absent" }] })];
    expect(clientsARappeler({ clients, equipements: eqs, jour: J })).toHaveLength(0);
    expect(clientsARappeler({ clients, equipements: eqs, jour: "2027-01-05" })).toHaveLength(1);
  });
  it("un refus ferme la boucle pour cette échéance seulement", () => {
    const eqs = [eq("ea", "a", "2026-11-27", { refusEcheance: "2026-11-27" })];
    expect(clientsARappeler({ clients, equipements: eqs, jour: J })).toHaveLength(0);
  });
});

describe("Rappels automatiques : un seul envoi par échéance", () => {
  const clients = [cli("a"), cli("b", { email: "" })];
  const equipements = [eq("ea", "a", "2026-12-20"), eq("eb", "b", "2026-12-20")];
  const base = { clients, equipements, interventions: [], jour: J, reglages: { avanceJours: 30, email: true, sms: false } };
  it("programme un e-mail seulement pour les clients qui ont une adresse", () => {
    const r = rappelsProgrammes({ ...base, rappels: [] });
    expect(r.map((x) => x.id)).toEqual([rappelId("ea", "2026-12-20", "email")]);
  });
  it("ne renvoie jamais un rappel déjà envoyé pour la même échéance", () => {
    const deja = [{ id: rappelId("ea", "2026-12-20", "email"), etat: "envoye" }];
    expect(rappelsProgrammes({ ...base, rappels: deja })).toHaveLength(0);
  });
  it("renvoie à l'échéance suivante (nouvel identifiant)", () => {
    const deja = [{ id: rappelId("ea", "2026-12-20", "email"), etat: "envoye" }];
    const r = rappelsProgrammes({ ...base, jour: "2027-12-01", equipements: [eq("ea", "a", "2027-12-20")], rappels: deja });
    expect(r).toHaveLength(1);
    expect(r[0].id).toBe(rappelId("ea", "2027-12-20", "email"));
  });
  it("respecte l'exclusion décidée par l'artisan", () => {
    const r = rappelsProgrammes({ ...base, equipements: [eq("ea", "a", "2026-12-20", { exclusions: ["2026-12-20"] })], rappels: [] });
    expect(r).toHaveLength(0);
  });
  it("le SMS est optionnel et ignore les numéros invalides", () => {
    const r = rappelsProgrammes({ ...base, clients: [cli("a", { telInvalide: true })], reglages: { avanceJours: 30, email: false, sms: true }, rappels: [] });
    expect(r).toHaveLength(0);
  });
});

describe("Import CSV sans doublon", () => {
  const csv = "\uFEFFNom;Téléphone;Adresse;Ville;Dernier ramonage\n" +
    "Mme Fabre;06 12 34 56 78;4 impasse des Oliviers;Bressols;15/12/2025\n" +
    "\"Roche, Jean\";+33 6 98 76 54 32;28 av. de Toulouse;Montauban;2025-12-12\n" +
    "Fabre Marie;0612345678;autre adresse;Bressols;\n" +
    "M. Vidal;;Chemin de la Plaine;Labastide;01/12/2025\n" +
    ";0600000000;;;\n" +
    "Vidal;;chemin de la plaine;LABASTIDE;\n" +
    "Perrin;0611111111;;;31/02/2025\n";
  const { entetes, lignes, separateur } = lireCSV(csv);
  const correspondance = devinerCorrespondance(entetes);
  it("détecte le séparateur, les colonnes et les guillemets", () => {
    expect(separateur).toBe(";");
    expect(correspondance).toEqual({ 0: "nom", 1: "tel", 2: "adresse", 3: "commune", 4: "derniereIntervention" });
    expect(lignes[1][0]).toBe("Roche, Jean");
  });
  it("normalise les numéros français", () => {
    expect(normTel("+33 6 98 76 54 32")).toBe("0698765432");
    expect(normTel("06.12.34.56.78")).toBe("0612345678");
  });
  it("sépare nouveaux, doublons (fichier et existants) et erreurs, sans rien perdre", () => {
    const existants = [{ id: "x", nom: "Jean Roche", tel: "06 98 76 54 32", adresse: "", commune: "" }];
    const r = preparerImport({ lignes, correspondance, existants });
    expect(r.nouveaux.map((n) => n.donnees.nom)).toEqual(["Mme Fabre", "M. Vidal"]);
    expect(r.doublons).toEqual([
      expect.objectContaining({ ligne: 3, raison: "Même téléphone", avec: "Jean Roche" }),
      expect.objectContaining({ ligne: 4, raison: "Même téléphone", avec: "ligne 2 du fichier" }),
      expect.objectContaining({ ligne: 7, raison: "Même nom et même adresse", avec: "ligne 5 du fichier" }),
    ]);
    expect(r.erreurs).toEqual([{ ligne: 6, raison: "Nom manquant" }, { ligne: 8, raison: "Date illisible : « 31/02/2025 »" }]);
    expect(r.nouveaux.length + r.doublons.length + r.erreurs.length).toBe(lignes.length);
    expect(r.nouveaux[0].donnees.derniereIntervention).toBe("2025-12-15");
  });
});

describe("Suivi : fait, à facturer, payé", () => {
  const I = [
    { id: "1", clientId: "a", date: "2026-12-02", etat: "faite", montant: 75, facturation: "paye", prestation: "Ramonage" },
    { id: "2", clientId: "a", date: "2026-12-05", etat: "faite", montant: 95.5, facturation: "facture", prestation: "Chaudière" },
    { id: "3", clientId: "b", date: "2026-12-09", etat: "faite", montant: 110, prestation: "Poêle" },
    { id: "4", clientId: "b", date: "2026-12-20", etat: "prevue", montant: 80 },
    { id: "5", clientId: "b", date: "2026-11-30", etat: "faite", montant: 60, facturation: "a_facturer" },
  ];
  it("calcule les totaux du mois", () => {
    expect(totauxMois(I, "2026-12")).toEqual({ realisees: 3, montantRealise: 280.5, facture: 170.5, encaisse: 75, resteAFacturer: 110 });
  });
  it("filtre par état", () => {
    expect(filtrer(I, "fait", "2026-12").map((i) => i.id)).toEqual(["1", "2", "3"]);
    expect(filtrer(I, "a_facturer", "2026-12").map((i) => i.id)).toEqual(["2", "3"]);
    expect(filtrer(I, "paye", "2026-12").map((i) => i.id)).toEqual(["1"]);
  });
  it("passe d'à facturer à facturé puis payé", () => {
    expect(etapeSuivante(undefined)).toBe("facture");
    expect(etapeSuivante("facture")).toBe("paye");
  });
  it("exporte un CSV lisible par Excel", () => {
    const t = exportCSV(I.slice(0, 2), (id) => ({ nom: id === "a" ? "Mme \"Fabre\"" : "", commune: "Bressols" }));
    expect(t.startsWith("\uFEFF")).toBe(true);
    expect(t).toContain('"2026-12-05";"Mme ""Fabre""";"Bressols";"Chaudière";"95,50";"Facturé"');
  });
});

describe("Planning", () => {
  const I = [
    { id: "1", date: J, heure: "08:00", duree: 60, clientId: "a" },
    { id: "2", date: J, heure: "09:30", duree: 45, clientId: "b" },
    { id: "3", date: J, heure: "11:00", duree: 60, clientId: "a" },
  ];
  it("avertit en cas de chevauchement", () => {
    expect(chevauchements(I, { date: J, heure: "08:30", duree: 30 }).map((i) => i.id)).toEqual(["1"]);
    expect(chevauchements(I, { date: J, heure: "09:00", duree: 30 })).toHaveLength(0);
    expect(chevauchements(I, { id: "2", date: J, heure: "09:30", duree: 45 })).toHaveLength(0);
  });
  it("regroupe par commune pour limiter les kilomètres", () => {
    const g = grouperParCommune(I, (i) => (i.clientId === "a" ? "Bressols" : "Montauban"));
    expect(g.map((x) => [x.commune, x.items.map((i) => i.id)])).toEqual([["Bressols", ["1", "3"]], ["Montauban", ["2"]]]);
  });
});
