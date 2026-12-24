/**
 * Géocodage d'adresses via Nominatim (OpenStreetMap), avec cache local.
 * Nominatim limite à 1 requête par seconde : les appels non cachés sont espacés.
 */

const CACHE_KEY = "gie_geocode_cache_v1";
const MIN_INTERVAL_MS = 1100;

let lastCallAt = 0;

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

function writeCache(cache) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    /* quota dépassé : on se passe du cache */
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function searchNominatim(query, signal) {
  const elapsed = Date.now() - lastCallAt;
  if (elapsed < MIN_INTERVAL_MS) await wait(MIN_INTERVAL_MS - elapsed);
  lastCallAt = Date.now();
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=fr&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { signal, headers: { Accept: "application/json" } });
  if (!res.ok) return null;
  const [hit] = await res.json();
  if (!hit) return null;
  return { lat: Number(hit.lat), lng: Number(hit.lon) };
}

/**
 * Coordonnées d'une adresse ; à défaut, de la ville puis du pays (`precision` l'indique).
 * @returns {Promise<{ lat: number, lng: number, precision: "adresse"|"ville"|"pays" } | null>}
 */
export async function geocodeLocation({ address, city, country }, { signal } = {}) {
  const clean = (v) => String(v || "").trim();
  const attempts = [
    { precision: "adresse", query: [address, city, country].map(clean).filter(Boolean).join(", ") },
    { precision: "ville", query: [city, country].map(clean).filter(Boolean).join(", ") },
    { precision: "pays", query: clean(country) },
  ].filter((a, i, list) => a.query && list.findIndex((b) => b.query === a.query) === i);

  const cache = readCache();
  for (const { precision, query } of attempts) {
    const key = query.toLowerCase();
    if (key in cache) {
      if (cache[key]) return { ...cache[key], precision };
      continue;
    }
    const point = await searchNominatim(query, signal);
    cache[key] = point;
    writeCache(cache);
    if (point) return { ...point, precision };
  }
  return null;
}
