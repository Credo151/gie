import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";

const PUBLIC_PROVIDER_URL = "https://open.er-api.com/v6/latest/EUR";
const CLIENT_TTL_MS = 30 * 60_000;

/** Parités fixes légales avec l'euro, utilisables même hors ligne. */
const FIXED_EUR_PARITIES = {
  EUR: 1,
  XOF: 655.957,
  XAF: 655.957,
  KMF: 491.96775,
  CVE: 110.265,
};

let cached = null;

async function fetchFromProvider() {
  const res = await fetch(PUBLIC_PROVIDER_URL);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (data?.result !== "success" || !data.rates) {
    throw new Error("Réponse du fournisseur de taux invalide");
  }
  return {
    base: "EUR",
    rates: { ...data.rates, ...FIXED_EUR_PARITIES },
    updatedAt: data.time_last_update_utc
      ? new Date(data.time_last_update_utc).toISOString()
      : null,
    source: "open.er-api.com",
    stale: false,
  };
}

async function fetchFromApi() {
  const res = await fetch(`${API_BASE_URL}/exchange-rates`);
  if (!res.ok) throw new Error("Impossible de charger les taux de change");
  return res.json();
}

/**
 * Taux « 1 EUR = x devise » (mis en cache 30 min côté navigateur).
 * @returns {Promise<{ base: string, rates: Record<string, number>, updatedAt: string|null, source: string, stale: boolean }>}
 */
export async function getExchangeRates({ force = false } = {}) {
  if (!force && cached && Date.now() - cached.at < CLIENT_TTL_MS) {
    return cached.data;
  }
  try {
    const data = USE_MOCK_JSON ? await fetchFromProvider() : await fetchFromApi();
    cached = { data, at: Date.now() };
    return data;
  } catch (err) {
    if (cached) return { ...cached.data, stale: true };
    console.warn("[taux de change]", err.message);
    return {
      base: "EUR",
      rates: { ...FIXED_EUR_PARITIES },
      updatedAt: null,
      source: "parités fixes",
      stale: true,
    };
  }
}

export const EXCHANGE_RATES_REFRESH_MS = CLIENT_TTL_MS;
