// Dates « locales » au format AAAA-MM-JJ (jamais toISOString, pour éviter les décalages UTC).
export const pad = (n) => String(n).padStart(2, "0");
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => {
  const [y, m, d] = String(s).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
export const today = () => ymd(new Date());
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
// Ajoute des mois en gardant le jour, ou le dernier jour du mois si le jour n'existe pas (31 janv. + 1 mois = 28/29 févr.).
export const addMonths = (s, n) => {
  const d = parse(s), day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return ymd(d);
};
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const isValidYmd = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && ymd(parse(s)) === s;
export const mois = (s) => String(s).slice(0, 7);
// Lundi de la semaine qui contient s.
export const lundi = (s) => { const d = parse(s); const j = (d.getDay() + 6) % 7; d.setDate(d.getDate() - j); return ymd(d); };

export const fDate = (s, o) => parse(s).toLocaleDateString("fr-FR", o || { weekday: "long", day: "numeric", month: "long" });
export const fLong = (s) => (s ? fDate(s, { day: "numeric", month: "long", year: "numeric" }) : "—");
export const fCourt = (s) => (s ? fDate(s, { day: "numeric", month: "short", year: "numeric" }) : "—");
export const fHeure = (h) => { if (!h) return "—"; const [a, b] = h.split(":"); return `${Number(a)} h ${b}`; };
export const minutes = (h) => { const [a, b] = String(h || "0:0").split(":").map(Number); return a * 60 + (b || 0); };
export const deMinutes = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

// Parse une date française ou ISO venant d'un CSV : 15/12/2025, 15-12-2025, 2025-12-15.
export const dateDepuisTexte = (t) => {
  const s = String(t || "").trim();
  if (!s) return "";
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) { const r = `${m[1]}-${pad(m[2])}-${pad(m[3])}`; return isValidYmd(r) ? r : ""; }
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; const r = `${y}-${pad(m[2])}-${pad(m[1])}`; return isValidYmd(r) ? r : ""; }
  return "";
};
