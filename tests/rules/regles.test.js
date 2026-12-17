// Tests des règles de sécurité Firestore. À lancer avec : npm run test:rules (démarre l'émulateur).
import { readFileSync } from "node:fs";
import { describe, it, beforeAll, afterAll, beforeEach } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs, updateDoc } from "firebase/firestore";

let env;
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-rappel",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
});
afterAll(() => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "artisans/karim"), { nom: "Karim", metier: "ramonage" });
    await setDoc(doc(db, "artisans/karim/clients/c1"), { nom: "Mme Fabre", tel: "0612345678" });
    await setDoc(doc(db, "artisans/karim/envois/e1"), { canal: "email" });
    await setDoc(doc(db, "artisans/karim/journal/j1"), { action: "client_cree" });
  });
});

const karim = () => env.authenticatedContext("karim").firestore();
const julie = () => env.authenticatedContext("julie").firestore();
const anonyme = () => env.unauthenticatedContext().firestore();

describe("Un artisan ne voit que ses données", () => {
  it("Karim lit ses clients", async () => {
    await assertSucceeds(getDoc(doc(karim(), "artisans/karim/clients/c1")));
    await assertSucceeds(getDocs(collection(karim(), "artisans/karim/clients")));
  });
  it("Julie ne peut pas lire les clients de Karim, même en devinant l'identifiant", async () => {
    await assertFails(getDoc(doc(julie(), "artisans/karim/clients/c1")));
    await assertFails(getDocs(collection(julie(), "artisans/karim/clients")));
    await assertFails(getDoc(doc(julie(), "artisans/karim")));
  });
  it("Julie ne peut ni écrire ni supprimer chez Karim", async () => {
    await assertFails(setDoc(doc(julie(), "artisans/karim/clients/c2"), { nom: "Intrus" }));
    await assertFails(updateDoc(doc(julie(), "artisans/karim/clients/c1"), { nom: "Modifié" }));
    await assertFails(deleteDoc(doc(julie(), "artisans/karim/clients/c1")));
  });
  it("Sans connexion, aucune donnée client n'est visible", async () => {
    await assertFails(getDoc(doc(anonyme(), "artisans/karim/clients/c1")));
  });
});

describe("Validation et journaux", () => {
  it("un client sans nom est refusé", async () => {
    await assertFails(setDoc(doc(karim(), "artisans/karim/clients/c3"), { nom: "" }));
  });
  it("une intervention avec un état inconnu est refusée", async () => {
    await assertFails(setDoc(doc(karim(), "artisans/karim/interventions/i1"), { clientId: "c1", date: "2026-12-15", etat: "bidon" }));
    await assertSucceeds(setDoc(doc(karim(), "artisans/karim/interventions/i1"), { clientId: "c1", date: "2026-12-15", etat: "prevue", montant: 75 }));
  });
  it("le journal des envois est en lecture seule pour l'artisan", async () => {
    await assertSucceeds(getDoc(doc(karim(), "artisans/karim/envois/e1")));
    await assertFails(setDoc(doc(karim(), "artisans/karim/envois/e2"), { canal: "email" }));
  });
  it("le journal d'actions s'ajoute mais ne se modifie pas", async () => {
    await assertSucceeds(setDoc(doc(karim(), "artisans/karim/journal/j2"), { action: "rdv_pris" }));
    await assertFails(updateDoc(doc(karim(), "artisans/karim/journal/j1"), { action: "autre" }));
  });
  it("les collections inconnues et les jetons de confirmation sont fermés", async () => {
    await assertFails(setDoc(doc(karim(), "artisans/karim/divers/x"), { a: 1 }));
    await assertFails(getDoc(doc(karim(), "confirmations/abc")));
  });
  it("Karim peut supprimer ses propres données (suppression du compte)", async () => {
    await assertSucceeds(deleteDoc(doc(karim(), "artisans/karim/clients/c1")));
    await assertSucceeds(deleteDoc(doc(karim(), "artisans/karim/journal/j1")));
    await assertSucceeds(deleteDoc(doc(karim(), "artisans/karim")));
  });
});
