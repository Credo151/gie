/** Devise par pays (libellé FR), alignée sur gie_platform/src/constants/countriesCurrencies.js. */
const COUNTRY_CURRENCY = {
  "Afrique du Sud": "ZAR",
  Algérie: "DZD",
  Allemagne: "EUR",
  Angola: "AOA",
  Belgique: "EUR",
  Bénin: "XOF",
  Brésil: "BRL",
  "Burkina Faso": "XOF",
  Burundi: "BIF",
  Cameroun: "XAF",
  Canada: "CAD",
  "Cap-Vert": "CVE",
  Chine: "CNY",
  Congo: "XAF",
  "Côte d'Ivoire": "XOF",
  Djibouti: "DJF",
  Égypte: "EGP",
  "Émirats arabes unis": "AED",
  Espagne: "EUR",
  "États-Unis": "USD",
  Éthiopie: "ETB",
  France: "EUR",
  Gabon: "XAF",
  Gambie: "GMD",
  Ghana: "GHS",
  Guinée: "GNF",
  "Guinée-Bissau": "XOF",
  "Guinée équatoriale": "XAF",
  Inde: "INR",
  Italie: "EUR",
  Kenya: "KES",
  Libéria: "LRD",
  Libye: "LYD",
  Luxembourg: "EUR",
  Madagascar: "MGA",
  Mali: "XOF",
  Maroc: "MAD",
  Maurice: "MUR",
  Mauritanie: "MRU",
  Mozambique: "MZN",
  Niger: "XOF",
  Nigéria: "NGN",
  "Pays-Bas": "EUR",
  Portugal: "EUR",
  "République centrafricaine": "XAF",
  "République démocratique du Congo": "CDF",
  "Royaume-Uni": "GBP",
  Rwanda: "RWF",
  "Sao Tomé-et-Principe": "STN",
  Sénégal: "XOF",
  Seychelles: "SCR",
  "Sierra Leone": "SLE",
  Suisse: "CHF",
  Tchad: "XAF",
  Tanzanie: "TZS",
  Togo: "XOF",
  Tunisie: "TND",
  Turquie: "TRY",
  Ouganda: "UGX",
  Zambie: "ZMW",
  Zimbabwe: "ZWL",
};

const ALIASES = {
  FCFA: "XOF",
  CFA: "XOF",
  "F CFA": "XOF",
  EURO: "EUR",
  EUROS: "EUR",
  "€": "EUR",
  $: "USD",
  DOLLAR: "USD",
  DOLLARS: "USD",
  "£": "GBP",
};

/** Code ISO 4217 (« FCFA » → XOF, « € » → EUR), "" si invalide. */
export function normalizeCurrency(value) {
  const upper = String(value || "").trim().toUpperCase();
  if (!upper) return "";
  const code = ALIASES[upper] || upper;
  return /^[A-Z]{3}$/.test(code) ? code : "";
}

/** Devise lue dans un montant affiché (« 300 000 FCFA », « 3 400,00 € »). */
export function detectCurrency(text) {
  const raw = String(text || "").trim();
  if (!raw) return "";
  if (raw.includes("€")) return "EUR";
  if (raw.includes("£")) return "GBP";
  if (raw.includes("$")) return "USD";
  const match = raw.replace(/[\d\s.,\u00A0\u202F-]+/g, " ").trim();
  return normalizeCurrency(match);
}

export function currencyForCountry(country) {
  return COUNTRY_CURRENCY[String(country || "").trim()] || "";
}

/** Montant saisi ou importé : « 1 250 000 », « 1250,50 », « 1.250.000,50 ». */
export function parseDecimal(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : NaN;
  let s = String(value ?? "")
    .replace(/[\s\u00A0\u202F]/g, "")
    .replace(/[^\d.,-]/g, "");
  if (!s) return NaN;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    const decimalSep = lastComma > lastDot ? "," : ".";
    const thousandsSep = decimalSep === "," ? "." : ",";
    s = s.split(thousandsSep).join("").replace(decimalSep, ".");
  } else if (lastComma > -1) {
    s = s.replace(/,/g, ".");
  }
  if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

export function roundAmount(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}
