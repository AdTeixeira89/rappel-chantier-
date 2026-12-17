// Lectures dérivées de l'état, partagées par les écrans.
import { S } from "../store.js";
import { metier } from "../domain/metiers.js";
import { clientsARappeler, statutClient, echeanceEquipement, rdvPrisPour } from "../domain/echeances.js";
import { today } from "../domain/dates.js";

export const REGLAGES_DEFAUT = {
  delaiAffichage: 30, avanceJours: 30, email: true, sms: false,
  modeleEmail: "Bonjour {client},\n\nVotre {prestation} arrive à échéance le {echeance}. Pour convenir d’un rendez-vous, il suffit de répondre en un clic :\n{lien}\n\nBien cordialement,\n{artisan} — {entreprise}",
  modeleSms: "Bonjour, c’est {artisan} ({entreprise}). Votre {prestation} arrive à échéance le {echeance}. Je vous appelle pour fixer un rendez-vous.",
  modeleConfirm: "Bonjour, c’est {artisan}. Je vous confirme notre rendez-vous le {date} à {heure} pour : {prestation}. À bientôt.",
};
export const reglages = () => ({ ...REGLAGES_DEFAUT, ...(S.profil?.reglages || {}) });
export const M = () => metier(S.profil?.metier);
export const clientDe = (id) => S.clients.find((c) => c.id === id);
export const equipementDe = (id) => S.equipements.find((e) => e.id === id);
export const equipementsDe = (clientId) => S.equipements.filter((e) => e.clientId === clientId);
export const interventionsDe = (clientId) => S.interventions.filter((i) => i.clientId === clientId);
export const interventionsDu = (date) => S.interventions.filter((i) => i.date === date && i.etat !== "annulee").sort((a, b) => (a.heure || "99").localeCompare(b.heure || "99"));
export const aRappeler = (jour = today()) => clientsARappeler({ clients: S.clients, equipements: S.equipements, interventions: S.interventions, jour, delai: reglages().delaiAffichage });
export const statutDe = (clientId) => statutClient(clientId, S.equipements, today(), reglages().delaiAffichage, S.interventions);
export { echeanceEquipement, rdvPrisPour };
export const LIBELLE_STATUT = { retard: "En retard", bientot: "À rappeler bientôt", a_jour: "À jour", rdv: "Rendez-vous pris", inconnu: "Sans échéance" };
export const prenom = () => (S.profil?.nom || "").split(/\s+/)[0];
export const artisanNom = () => S.profil?.nom || "votre artisan";
export const aDesDemos = () => S.clients.some((c) => c.demo);
