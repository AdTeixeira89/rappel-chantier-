// Envoi par Brevo (ex-Sendinblue), fournisseur français pour l'e-mail et le SMS transactionnels.
// Pour changer de fournisseur, remplacer uniquement ce fichier.
const telInternational = (t) => {
  let d = String(t || "").replace(/[^\d+]/g, "");
  if (d.startsWith("00")) d = "+" + d.slice(2);
  if (d.startsWith("0")) d = "+33" + d.slice(1);
  return d.replace("+", "");
};

export async function envoyerBrevo(envoi, { cle, expediteur }) {
  if (!cle) return { ok: false, erreur: "Clé Brevo absente" };
  const appel = (url, corps) => fetch(url, { method: "POST", headers: { "api-key": cle, "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(corps) });
  let r;
  if (envoi.canal === "email") {
    if (!expediteur) return { ok: false, erreur: "Adresse d'envoi non configurée" };
    r = await appel("https://api.brevo.com/v3/smtp/email", {
      sender: { email: expediteur, name: envoi.nomExpediteur || "Rappel Chantier" },
      to: [{ email: envoi.a }],
      replyTo: envoi.repondreA ? { email: envoi.repondreA } : undefined,
      subject: envoi.sujet,
      textContent: envoi.texte,
    });
  } else {
    r = await appel("https://api.brevo.com/v3/transactionalSMS/sms", {
      sender: (envoi.nomExpediteur || "Rappel").replace(/[^A-Za-z0-9]/g, "").slice(0, 11) || "Rappel",
      recipient: telInternational(envoi.a), content: envoi.texte, type: "transactional",
    });
  }
  const json = await r.json().catch(() => ({}));
  return r.ok ? { ok: true, idFournisseur: json.messageId || json.reference || "" } : { ok: false, erreur: json.message || `Erreur ${r.status}` };
}
