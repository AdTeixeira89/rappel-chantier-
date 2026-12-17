import { auth, configManquante, modeEssai } from "../firebase.js";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail } from "firebase/auth";
import { esc, ic, messageErreur } from "./kit.js";
import { listeMetiers } from "../domain/metiers.js";

// Écran de connexion / création de compte / mot de passe oublié.
export function ecranConnexion(racine, { onInscription }) {
  let mode = "connexion";
  const rendre = (msg = "", type = "err") => {
    racine.innerHTML = `<main class="auth">
      <span class="logo">${ic("flame")}</span>
      <h1>Rappel <span>Chantier</span></h1>
      <p class="promesse">Chaque matin, les clients à rappeler, la tournée du jour, et le bon d’intervention signé avant de repartir — sans logiciel de chantier.</p>
      ${modeEssai ? `<div class="bandeau demo">Mode essai : tout reste sur cet appareil, sans Firebase. Créez un compte fictif pour découvrir l’app.</div>` : ""}
      ${configManquante ? `<div class="bandeau err">Configuration Firebase absente : l’app est branchée sur l’émulateur local. Voir le fichier LISEZMOI.</div>` : ""}
      ${msg ? `<div class="bandeau ${type}" role="alert">${esc(msg)}</div>` : ""}
      <form class="form" id="f-auth" novalidate>
        ${mode === "inscription" ? `<label>Prénom et nom<input class="champ" id="a-nom" autocomplete="name" required></label>
          <label>Votre métier principal<select class="champ" id="a-metier">${listeMetiers().map((m) => `<option value="${m.id}">${esc(m.nom)}</option>`).join("")}</select></label>` : ""}
        <label>E-mail<input class="champ" id="a-email" type="email" autocomplete="email" inputmode="email" required></label>
        ${mode !== "oubli" ? `<label>Mot de passe<input class="champ" id="a-mdp" type="password" autocomplete="${mode === "inscription" ? "new-password" : "current-password"}" minlength="8" required></label>` : ""}
        <button class="btn p g" type="submit">${mode === "connexion" ? "Se connecter" : mode === "inscription" ? "Créer mon compte — essai 30 jours" : "Recevoir le lien de réinitialisation"}</button>
      </form>
      <div class="pile">
        ${mode !== "connexion" ? `<button class="lien" data-m="connexion">J’ai déjà un compte</button>` : `<button class="btn g" data-m="inscription">Créer un compte</button><button class="lien" data-m="oubli">Mot de passe oublié ?</button>`}
      </div>
    </main>`;
    racine.querySelectorAll("[data-m]").forEach((b) => b.addEventListener("click", () => { mode = b.dataset.m; rendre(); }));
    racine.querySelector("#f-auth").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = racine.querySelector("#a-email").value.trim();
      const mdp = racine.querySelector("#a-mdp")?.value || "";
      const bouton = e.target.querySelector("button[type=submit]");
      if (!email) return rendre("Indiquez votre e-mail.");
      if (mode !== "oubli" && mdp.length < 8) return rendre("Le mot de passe doit faire 8 caractères au minimum.");
      bouton.disabled = true;
      try {
        if (mode === "connexion") await signInWithEmailAndPassword(auth, email, mdp);
        else if (mode === "inscription") {
          const nom = racine.querySelector("#a-nom").value.trim();
          const metier = racine.querySelector("#a-metier").value;
          if (!nom) { bouton.disabled = false; return rendre("Indiquez votre prénom et votre nom."); }
          onInscription({ nom, metier, email });
          await createUserWithEmailAndPassword(auth, email, mdp);
        } else {
          await sendPasswordResetEmail(auth, email);
          mode = "connexion";
          rendre("Si un compte existe pour cette adresse, un e-mail de réinitialisation vient de partir. Pensez aux courriers indésirables.", "info");
        }
      } catch (err) {
        rendre(messageErreur(err));
      }
    });
  };
  rendre();
}
