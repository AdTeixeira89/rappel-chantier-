export const nomFichierBon = (i, client) => `Bon ${String(i.date || "")} ${String(client?.nom || "client").replace(/[^\p{L}\p{N} _-]+/gu, "").replace(/\s+/g, " ").trim()}.pdf`;
