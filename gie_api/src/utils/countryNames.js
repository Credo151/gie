/** Libellés pays (codes ISO) — aligné barre filiale Quitus. */
const PAYS = {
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
  GA: "Gabon",
  CG: "Congo",
  CD: "RD Congo",
  GN: "Guinée",
  GW: "Guinée-Bissau",
  IN: "Inde",
  KE: "Kenya",
  ZM: "Zambie",
  TZ: "Tanzanie",
  SS: "Sud-Soudan",
  GQ: "Guinée équatoriale",
  TD: "Tchad",
  CF: "Centrafrique",
  KM: "Comores",
  CA: "Canada",
  BE: "Belgique",
  CH: "Suisse",
  DE: "Allemagne",
  ES: "Espagne",
  GB: "Royaume-Uni",
  US: "États-Unis",
};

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
  gabon: "GA",
  congo: "CG",
  "rd congo": "CD",
  "republique democratique du congo": "CD",
  guinee: "GN",
  "guinee-bissau": "GW",
  "guinee bissau": "GW",
  "guinea-bissau": "GW",
  "guinee equatoriale": "GQ",
  inde: "IN",
  india: "IN",
  kenya: "KE",
  zambie: "ZM",
  zambia: "ZM",
  tanzanie: "TZ",
  tanzania: "TZ",
  "sud-soudan": "SS",
  "sud soudan": "SS",
  "south sudan": "SS",
  tchad: "TD",
  centrafrique: "CF",
  "republique centrafricaine": "CF",
  comores: "KM",
  canada: "CA",
  belgique: "BE",
  suisse: "CH",
  allemagne: "DE",
  espagne: "ES",
  "royaume-uni": "GB",
  "états-unis": "US",
  "etats-unis": "US",
};

/**
 * @param {string | null | undefined} code
 * @returns {string}
 */
export function nomPays(code) {
  const raw = String(code || "").trim();
  if (!raw) return "Sans pays";
  const upper = raw.toUpperCase();
  if (PAYS[upper]) return PAYS[upper];
  // Déjà un libellé long (ex. « Bénin » stocké en base)
  if (raw.length > 3) return raw;
  return upper;
}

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
