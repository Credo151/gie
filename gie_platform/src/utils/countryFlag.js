/** Utilitaires drapeau / pays (ISO2) pour barre filiale et bandeau. */

const NOM_VERS_ISO = {
  france: "FR",
  togo: "TG",
  bénin: "BJ",
  benin: "BJ",
  "burkina faso": "BF",
  "côte d'ivoire": "CI",
  "cote d'ivoire": "CI",
  "côte d’ivoire": "CI",
  ghana: "GH",
  niger: "NE",
  sénégal: "SN",
  senegal: "SN",
  mali: "ML",
  nigeria: "NG",
  cameroun: "CM",
  canada: "CA",
  belgique: "BE",
  suisse: "CH",
  allemagne: "DE",
  espagne: "ES",
  "royaume-uni": "GB",
  "états-unis": "US",
  "etats-unis": "US",
  inde: "IN",
  india: "IN",
  "guinee-bissau": "GW",
  "guinee bissau": "GW",
  "guinea-bissau": "GW",
  kenya: "KE",
  zambie: "ZM",
  zambia: "ZM",
  soudan: "SD",
  "sud-soudan": "SS",
  "sud soudan": "SS",
  "south sudan": "SS",
  // RDC — variantes fréquentes en base / Quitus
  rdc: "CD",
  "rd congo": "CD",
  "r.d. congo": "CD",
  "rep. dem. congo": "CD",
  "republique democratique du congo": "CD",
  "republique démocratique du congo": "CD",
  "congo-kinshasa": "CD",
  "congo kinshasa": "CD",
  "democratic republic of the congo": "CD",
  "democratic republic of congo": "CD",
  // RCA
  rca: "CF",
  "rep. centraf.": "CF",
  "republique centrafricaine": "CF",
  "république centrafricaine": "CF",
  "central african republic": "CF",
  tanzanie: "TZ",
  tanzania: "TZ",
};

const ISO_VERS_NOM = {
  FR: "France",
  TG: "Togo",
  BJ: "Bénin",
  BF: "Burkina Faso",
  CI: "Côte d’Ivoire",
  GH: "Ghana",
  NE: "Niger",
  SN: "Sénégal",
  ML: "Mali",
  NG: "Nigeria",
  CM: "Cameroun",
  CA: "Canada",
  BE: "Belgique",
  CH: "Suisse",
  DE: "Allemagne",
  ES: "Espagne",
  GB: "Royaume-Uni",
  US: "États-Unis",
  IN: "Inde",
  GW: "Guinée-Bissau",
  KE: "Kenya",
  ZM: "Zambie",
  CD: "RDC",
  SD: "Soudan",
  SS: "Sud-Soudan",
  CF: "RCA",
  TZ: "Tanzanie",
};

/** Libellés courts pour sélecteurs compacts (topbar filiale). */
const ISO_VERS_NOM_COURT = {
  CD: "RDC",
  CF: "RCA",
  CI: "Côte d’Ivoire",
  BF: "Burkina Faso",
  GB: "R.-U.",
  US: "É.-U.",
};

/**
 * @param {string | null | undefined} value — ISO2 ou libellé
 * @returns {string} ISO2 ou ""
 */
export function countryToIso2(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^[A-Za-z]{2}$/.test(raw)) return raw.toUpperCase();
  const key = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const withAccents = raw.toLowerCase();
  return NOM_VERS_ISO[withAccents] || NOM_VERS_ISO[key] || "";
}

/**
 * @param {string | null | undefined} value
 * @returns {string}
 */
export function countryLabel(value) {
  const iso = countryToIso2(value);
  if (iso && ISO_VERS_NOM[iso]) return ISO_VERS_NOM[iso];
  const raw = String(value || "").trim();
  if (raw && raw.length > 2) return raw;
  return iso || "Sans pays";
}

/**
 * Libellé d'affichage : un pays, ou une liste « Togo, République démocratique du Congo ».
 * @param {string | null | undefined} value
 * @returns {string}
 */
export function countryDisplayLabel(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (!raw.includes(",")) return countryShortLabel(raw);
  return raw
    .split(/\s*,\s*/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => countryShortLabel(part))
    .join(", ");
}

/**
 * Libellé compact pour topbar / listes étroites (ex. Congo → « RDC »).
 * @param {string | null | undefined} value
 * @returns {string}
 */
export function countryShortLabel(value) {
  const iso = countryToIso2(value);
  if (iso && ISO_VERS_NOM_COURT[iso]) return ISO_VERS_NOM_COURT[iso];
  if (iso && ISO_VERS_NOM[iso]) return ISO_VERS_NOM[iso];
  const raw = String(value || "").trim();
  // Filet : abrège la RDC même si l’ISO n’a pas été résolu.
  const key = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (
    key.includes("republique democratique du congo") ||
    key === "rdc" ||
    key === "rd congo"
  ) {
    return "RDC";
  }
  if (
    key.includes("republique centrafricaine") ||
    key === "rca" ||
    key === "rep. centraf." ||
    key === "centrafrique"
  ) {
    return "RCA";
  }
  if (raw && raw.length > 2) return raw;
  return iso || "Sans pays";
}

/**
 * Emoji drapeau régional (ex. TG → 🇹🇬).
 * @param {string | null | undefined} value
 * @returns {string}
 */
export function countryFlagEmoji(value) {
  const iso = countryToIso2(value);
  if (!iso || iso.length !== 2) return "";
  const A = 0x1f1e6;
  return String.fromCodePoint(
    A + iso.charCodeAt(0) - 65,
    A + iso.charCodeAt(1) - 65,
  );
}

/**
 * URL image drapeau (flagcdn).
 * @param {string | null | undefined} value
 * @param {24 | 32 | 40} [w]
 * @returns {string}
 */
export function countryFlagUrl(value, w = 24) {
  const iso = countryToIso2(value);
  if (!iso) return "";
  const h = Math.round((w * 18) / 24);
  return `https://flagcdn.com/${w}x${h}/${iso.toLowerCase()}.png`;
}

/**
 * Libellé select : « 🇹🇬 Togo »
 * @param {string | null | undefined} value
 * @returns {string}
 */
export function countryOptionLabel(value) {
  const name = countryLabel(value);
  const flag = countryFlagEmoji(value);
  return flag ? `${flag} ${name}` : name;
}
