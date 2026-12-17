import { describe, it, expect } from "vitest";
import { traiterArtisan } from "../../functions/src/rappels-auto.js";
import { pageReponse } from "../../functions/src/page.js";

// Faux stockage : reproduit la réservation transactionnelle de index.js.
function banc({ echoue = false } = {}) {
  const rappels = new Map(), envois = [], journal = [];
  const donnees = () => ({
    profil: { nom: "Karim", entreprise: "Ramonage Exemple", reglages: { avanceJours: 30, email: true, sms: true } },
    clients: [{ id: "a", nom: "Mme Fabre", email: "fabre@exemple.invalid", tel: "0600000001" }],
    equipements: [{ id: "ea", clientId: "a", prochaineEcheance: "2026-12-20", periodicite: 12, prestation: "Ramonage" }],
    interventions: [],
    rappels: [...rappels.entries()].map(([id, r]) => ({ id, ...r })),
  });
  const ctx = {
    jour: "2026-12-15", baseUrl: "https://ex.invalid", jeton: () => "tok" + Math.random(),
    reserver: async (id, data) => { const r = rappels.get(id); if (r && r.etat !== "echec") return false; rappels.set(id, data); return true; },
    envoyer: async (e) => { envois.push(e); return echoue ? { ok: false, erreur: "Refusé" } : { ok: true, idFournisseur: "m1" }; },
    conclure: async (id, patch) => rappels.set(id, { ...rappels.get(id), ...patch }),
    journaliser: async (e) => journal.push(e),
  };
  return { rappels, envois, journal, run: () => traiterArtisan({ ...ctx, donnees: donnees() }), ctx, donnees };
}

describe("Rappels automatiques côté serveur", () => {
  it("envoie e-mail et SMS une seule fois par échéance, même si le passage tourne deux fois", async () => {
    const b = banc();
    expect(await b.run()).toEqual({ envoyes: 2, echecs: 0, ignores: 0 });
    expect(await b.run()).toEqual({ envoyes: 0, echecs: 0, ignores: 0 });
    expect(b.envois.map((e) => e.canal).sort()).toEqual(["email", "sms"]);
    expect(b.journal).toHaveLength(2);
  });
  it("deux passages simultanés ne doublent pas l'envoi (réservation)", async () => {
    const b = banc();
    const d = b.donnees();
    await Promise.all([traiterArtisan({ ...b.ctx, donnees: d }), traiterArtisan({ ...b.ctx, donnees: d })]);
    expect(b.envois).toHaveLength(2);
  });
  it("un échec est journalisé puis retenté au passage suivant", async () => {
    const b = banc({ echoue: true });
    expect((await b.run()).echecs).toBe(2);
    expect(b.journal.every((j) => j.etat === "echec")).toBe(true);
    expect((await b.run()).echecs).toBe(2);
    expect(b.envois).toHaveLength(4);
  });
  it("le message contient le lien de réponse et le nom de l'artisan", async () => {
    const b = banc(); await b.run();
    const mail = b.envois.find((e) => e.canal === "email");
    expect(mail.texte).toMatch(/https:\/\/ex\.invalid\/r\/tok/);
    expect(mail.texte).toContain("Karim");
    expect(mail.sujet).toBe("Votre ramonage arrive à échéance");
  });
  it("la page publique échappe le nom de l'artisan", () => {
    expect(pageReponse({ etat: "question", qui: "<script>x</script>" })).not.toContain("<script>x");
  });
});
