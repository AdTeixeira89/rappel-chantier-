// Page publique très simple affichée au client qui clique sur le lien du rappel.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function pageReponse({ etat, qui = "", choix = "", tel = "" }) {
  const corps = etat === "question"
    ? `<h1>${esc(qui)}</h1><p>Votre entretien arrive à échéance. Souhaitez-vous un rendez-vous ?</p>
       <form method="post"><button name="choix" value="rdv">Oui, rappelez-moi pour fixer un rendez-vous</button>
       <button name="choix" value="deja_fait" class="sec">C’est déjà fait, merci</button></form>
       ${tel ? `<p class="petit">Ou appelez directement : <a href="tel:${esc(tel.replace(/[^\d+]/g, ""))}">${esc(tel)}</a></p>` : ""}`
    : etat === "merci"
      ? `<h1>Merci !</h1><p>${choix === "rdv" ? `${esc(qui)} a bien reçu votre demande et vous rappelle très vite.` : "C’est noté, vous ne serez pas relancé pour cette échéance."}</p>`
      : `<h1>Lien expiré</h1><p>Ce lien n’est plus valable. Contactez directement votre artisan.</p>`;
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Rendez-vous d’entretien</title>
  <style>body{margin:0;font:18px/1.5 system-ui,sans-serif;background:#f6f8f7;color:#17222b}main{max-width:480px;margin:0 auto;padding:40px 22px}h1{font-size:1.7rem;line-height:1.15}
  button{display:block;width:100%;min-height:56px;margin:12px 0;border:0;border-radius:14px;background:#d94e14;color:#fff;font:700 1.05rem system-ui;cursor:pointer}
  button.sec{background:#fff;color:#17222b;border:1.5px solid #d3ddd8}.petit{color:#4f5f67}a{color:#d94e14;font-weight:700}</style></head>
  <body><main>${corps}</main></body></html>`;
}
