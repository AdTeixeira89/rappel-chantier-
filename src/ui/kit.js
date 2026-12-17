// Petits outils d'interface partagés par tous les écrans.
export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const ic = (n, cls = "") => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
export const eur = (n) => (Number(n) || 0).toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + " €";
export const eur2 = (n) => (Number(n) || 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
export const pl = (n, s, p) => `${n} ${n > 1 ? (p || s + "s") : s}`;
export const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");
export const initiales = (n) => String(n || "?").replace(/^(Mme|M\.|Mr|Mlle)\s+/i, "").split(/\s+/).map((m) => m.charAt(0)).join("").slice(0, 2).toUpperCase();
export const numero = (t) => String(t || "").replace(/[^\d+]/g, "");
export const telHref = (t) => "tel:" + numero(t);
export const smsHref = (t, body) => "sms:" + numero(t) + "?&body=" + encodeURIComponent(body);
export const itineraire = (adresse) => "https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=" + encodeURIComponent(adresse);
export const waze = (adresse) => "https://waze.com/ul?q=" + encodeURIComponent(adresse) + "&navigate=yes";
export const adresseComplete = (c) => [c.adresse, [c.codePostal, c.commune].filter(Boolean).join(" ")].filter(Boolean).join(", ");
export const nombre = (v) => Number(String(v ?? "").replace(",", ".").replace(/\s/g, "")) || 0;

// Message court en bas de l'écran.
let minuteur = null;
export function toast(message, erreur = false) {
  const t = $("toast");
  if (!t) return;
  t.querySelector("span").textContent = message;
  t.classList.toggle("err", erreur);
  t.classList.add("on");
  clearTimeout(minuteur);
  minuteur = setTimeout(() => t.classList.remove("on"), erreur ? 6000 : 3600);
}

// Feuille qui monte du bas de l'écran.
let aLaFermeture = null;
export function feuille(html, { onClose } = {}) {
  $("feuille-contenu").innerHTML = html;
  $("voile").classList.add("on");
  aLaFermeture = onClose || null;
  const p = $("feuille-contenu").querySelector("input:not([type=hidden]),select,textarea,button,a");
  if (p && p.tagName !== "BUTTON" && p.tagName !== "A") p.focus({ preventScroll: true });
  return $("feuille-contenu");
}
export function fermer() {
  $("voile").classList.remove("on");
  const f = aLaFermeture; aLaFermeture = null;
  if (f) f();
}
export const ouverte = () => $("voile").classList.contains("on");

// Confirmation explicite avant une action importante.
export function confirmer({ titre, texte, ok = "Confirmer", danger = false }) {
  return new Promise((resolve) => {
    let fait = false;
    const f = feuille(`<h2>${esc(titre)}</h2><p class="sous">${esc(texte)}</p>
      <div class="pile"><button class="btn g ${danger ? "danger" : "p"}" data-c="1">${esc(ok)}</button><button class="btn g" data-c="0">Annuler</button></div>`,
      { onClose: () => { if (!fait) resolve(false); } });
    f.querySelectorAll("[data-c]").forEach((b) => b.addEventListener("click", () => { fait = true; fermer(); resolve(b.dataset.c === "1"); }));
  });
}

// Messages d'erreur en français simple, jamais de code technique.
export function messageErreur(e) {
  const c = e?.code || "";
  const M = {
    "auth/invalid-credential": "E-mail ou mot de passe incorrect.",
    "auth/wrong-password": "E-mail ou mot de passe incorrect.",
    "auth/user-not-found": "Aucun compte avec cet e-mail.",
    "auth/email-already-in-use": "Un compte existe déjà avec cet e-mail. Connectez-vous ou réinitialisez le mot de passe.",
    "auth/weak-password": "Mot de passe trop court : 8 caractères au minimum.",
    "auth/invalid-email": "Adresse e-mail invalide.",
    "auth/too-many-requests": "Trop d’essais. Patientez quelques minutes puis réessayez.",
    "auth/network-request-failed": "Pas de réseau. Vérifiez la connexion puis réessayez.",
    "auth/requires-recent-login": "Par sécurité, reconnectez-vous puis recommencez.",
    "permission-denied": "Action refusée. Reconnectez-vous puis réessayez.",
    "unavailable": "Serveur injoignable. Vos modifications sont gardées et partiront au retour du réseau.",
    "resource-exhausted": "Trop de données d’un coup. Réessayez dans un instant.",
  };
  return M[c] || "Une erreur est survenue. Réessayez ; si cela continue, exportez vos données depuis Réglages et contactez le support.";
}

// Lit une image choisie sur le téléphone et la compresse (JPEG, 1280 px au plus) avant tout envoi.
export async function compresserImage(fichier, { max = 1280, qualite = 0.72 } = {}) {
  const url = URL.createObjectURL(fichier);
  try {
    const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
    const r = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    let q = qualite, data = c.toDataURL("image/jpeg", q);
    while (data.length > 600000 && q > 0.35) { q -= 0.1; data = c.toDataURL("image/jpeg", q); }
    return data;
  } finally { URL.revokeObjectURL(url); }
}

// Téléchargement d'un fichier généré, ou partage natif sur téléphone si possible.
export async function partagerOuTelecharger(blob, nom, { titre, texte } = {}) {
  const fichier = new File([blob], nom, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier], title: titre || nom, text: texte || "" }); return "partage"; }
    catch (e) { if (e?.name === "AbortError") return "annule"; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = nom;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return "telecharge";
}
