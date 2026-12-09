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
  CA: "Canada",
  BE: "Belgique",
  CH: "Suisse",
  DE: "Allemagne",
  ES: "Espagne",
  GB: "Royaume-Uni",
  US: "États-Unis",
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
