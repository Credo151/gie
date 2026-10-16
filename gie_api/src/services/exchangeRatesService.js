const PROVIDER_URL =
  process.env.EXCHANGE_RATES_URL || "https://open.er-api.com/v6/latest/EUR";
const PROVIDER_NAME = "open.er-api.com";
const CACHE_TTL_MS =
  Math.max(5, Number(process.env.EXCHANGE_RATES_TTL_MINUTES) || 60) * 60_000;
const FETCH_TIMEOUT_MS = 6000;

/** Parités fixes légales avec l'euro : prioritaires sur le fournisseur. */
const FIXED_EUR_PARITIES = {
  EUR: 1,
  XOF: 655.957,
  XAF: 655.957,
  KMF: 491.96775,
  CVE: 110.265,
};

let cache = null;
let inflight = null;

async function fetchProviderRates() {
  const res = await fetch(PROVIDER_URL, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (data?.result !== "success" || !data.rates || typeof data.rates !== "object") {
    throw new Error("réponse du fournisseur invalide");
  }
  const updated = data.time_last_update_utc ? new Date(data.time_last_update_utc) : new Date();
  return {
    rates: data.rates,
    updatedAt: Number.isNaN(updated.getTime()) ? new Date().toISOString() : updated.toISOString(),
    source: PROVIDER_NAME,
    fetchedAt: Date.now(),
  };
}

function present(entry, stale) {
  return {
    base: "EUR",
    rates: { ...entry.rates, ...FIXED_EUR_PARITIES },
    updatedAt: entry.updatedAt,
    source: entry.source,
    stale,
  };
}

/**
 * Taux « 1 EUR = x devise », rafraîchis au plus toutes les CACHE_TTL_MS.
 * En cas d'échec réseau : derniers taux connus, sinon parités fixes seules.
 */
export async function getEurExchangeRates() {
  if (cache && Date.now() - cache.fetchedAt < CACHE_TTL_MS) {
    return present(cache, false);
  }
  if (!inflight) {
    inflight = fetchProviderRates()
      .then((entry) => {
        cache = entry;
        return entry;
      })
      .finally(() => {
        inflight = null;
      });
  }
  try {
    return present(await inflight, false);
  } catch (err) {
    console.warn(`[exchange-rates] ${PROVIDER_NAME} indisponible : ${err.message}`);
    if (cache) return present(cache, true);
    return present({ rates: {}, updatedAt: null, source: "parités fixes" }, true);
  }
}
