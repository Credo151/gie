import { getDeviseForPays } from "../constants/countriesCurrencies";

const CURRENCY_SYMBOLS = { EUR: "€" };

const CURRENCY_ALIASES = {
  EURO: "EUR",
  EUROS: "EUR",
  DOLLAR: "USD",
  DOLLARS: "USD",
  FCFA: "XOF",
  CFA: "XOF",
};

/** Intl fr-FR sépare les milliers par des espaces insécables que jsPDF ne sait pas dessiner. */
function plainSpaces(value) {
  return String(value).replace(/[\u00A0\u202F]/g, " ");
}

export function normalizeCurrencyCode(value) {
  const upper = String(value || "").trim().toUpperCase();
  return CURRENCY_ALIASES[upper] || upper;
}

/** Nombre de décimales ISO 4217 (0 pour XOF, 2 pour EUR/USD…). */
export function currencyDecimals(code) {
  try {
    return new Intl.NumberFormat("fr-FR", { style: "currency", currency: code })
      .resolvedOptions().maximumFractionDigits;
  } catch {
    return 2;
  }
}

export function currencyLabel(code) {
  return CURRENCY_SYMBOLS[code] || code;
}

export function formatCurrency(amount, code) {
  const digits = currencyDecimals(code);
  const value = new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number(amount) || 0);
  return plainSpaces(`${value} ${currencyLabel(code)}`);
}

/** Entrées { devise: montant } triées : devise principale d'abord, puis ordre alphabétique. */
export function sortedCurrencyEntries(totals, mainCurrency) {
  return Object.entries(totals || {}).sort(([a], [b]) => {
    if (a === mainCurrency) return -1;
    if (b === mainCurrency) return 1;
    return a.localeCompare(b);
  });
}

/** Un montant par devise, sans conversion ; montant nul dans la devise principale si vide. */
export function formatTotalsByCurrency(totals, mainCurrency) {
  const entries = sortedCurrencyEntries(totals, mainCurrency);
  if (!entries.length) return [formatCurrency(0, mainCurrency)];
  return entries.map(([code, amount]) => formatCurrency(amount, code));
}

/** « 1 XOF = 0,001524 EUR » ou « 1 EUR = 655,957 XOF ». */
export function formatRate(rate, from, to) {
  const options = rate >= 1 ? { maximumFractionDigits: 4 } : { maximumSignificantDigits: 4 };
  const value = new Intl.NumberFormat("fr-FR", options).format(rate);
  return plainSpaces(`1 ${from} = ${value} ${to}`);
}

/** Devise figée sur un bulletin (fiche salaire), sinon repli. */
export function bulletinCurrency(bulletin, fallback = "XOF") {
  return (
    normalizeCurrencyCode(bulletin?.devise || bulletin?.fiscalSnapshot?.devise) ||
    normalizeCurrencyCode(fallback) ||
    "XOF"
  );
}

/**
 * Masse des nets : totaux par devise, puis somme convertie dans la devise du pays.
 * `converted` est null si un taux manque.
 */
export function payrollMassInCurrency(bulletins, companyCurrency, exchange) {
  const target = normalizeCurrencyCode(companyCurrency) || "XOF";
  const totals = {};
  for (const bulletin of bulletins || []) {
    const code = bulletinCurrency(bulletin, target);
    totals[code] = (totals[code] || 0) + (Number(bulletin?.netAPayer) || 0);
  }
  const entries = sortedCurrencyEntries(totals, target);
  let converted = 0;
  let complete = true;
  for (const [code, amount] of entries) {
    if (code === target) {
      converted += amount;
      continue;
    }
    const result = convertCurrency(amount, code, target, exchange);
    if (!result) {
      complete = false;
      break;
    }
    converted += result.amount;
  }
  if (!entries.length) converted = 0;
  return {
    entries,
    mixed: entries.length > 1,
    converted: entries.length && !complete ? null : converted,
    currency: target,
  };
}

/** Devise de facturation : devise fiscale de l'entreprise, sinon celle de son pays. */
export function resolveCompanyCurrency(fiscal) {
  const general = fiscal?.general || {};
  return (
    normalizeCurrencyCode(general.devise) ||
    getDeviseForPays(general.pays) ||
    "XOF"
  );
}

/** Devise choisie à la création du client (Autres paramètres). */
export function resolveClientCurrency(client) {
  return normalizeCurrencyCode(client?.crmExtended?.other?.devise) || null;
}

/**
 * Conversion entre deux devises à partir des taux « 1 EUR = x ».
 * @returns {{ from: string, to: string, rate: number, amount: number, updatedAt: string|null } | null}
 *   null si les devises sont identiques ou si un taux manque.
 */
export function convertCurrency(amount, from, to, exchange) {
  if (!from || !to || from === to) return null;
  const rateFrom = Number(exchange?.rates?.[from]);
  const rateTo = Number(exchange?.rates?.[to]);
  if (!(rateFrom > 0) || !(rateTo > 0)) return null;
  const rate = rateTo / rateFrom;
  const factor = 10 ** currencyDecimals(to);
  return {
    from,
    to,
    rate,
    amount: Math.round(amount * rate * factor) / factor,
    updatedAt: exchange?.updatedAt || null,
  };
}
