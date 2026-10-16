import countriesIsoFr from "../data/countriesIsoFr.json";

/** @type {Map<string, string>} */
const byIso = new Map(countriesIsoFr.map((r) => [r.iso2, r.nameFr]));

/** Entrepôt métier → ISO2 (clients historiques sans countryIso2). */
export const ENTREPOT_ID_TO_ISO2 = {
  benin: "BJ",
  togo: "TG",
  "cote-ivoire": "CI",
  senegal: "SN",
};

export function getCountryLabelFr(iso2) {
  if (!iso2 || typeof iso2 !== "string") return "";
  return byIso.get(iso2.toUpperCase()) || "";
}

/** Libellé pays pour affichage : ISO2 → nom FR, sinon ancien champ texte libre. */
export function formatBillingCountryDisplay(billing) {
  if (!billing || typeof billing !== "object") return "—";
  const iso = String(billing.countryIso2 || "").trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(iso)) {
    const label = getCountryLabelFr(iso);
    return label || iso;
  }
  const legacy = String(billing.country || "").trim();
  return legacy || "—";
}

export const COUNTRIES_FOR_SELECT = countriesIsoFr;

/**
 * ISO2 pays de facturation pour matricule / logique métier.
 * @param {{ crmExtended?: object, entrepotId?: string }} client
 * @returns {string} code à 2 lettres ou chaîne vide
 */
export function resolveBillingCountryIso2(client) {
  const bill = client?.crmExtended?.billing;
  const iso = bill && String(bill.countryIso2 || "").trim().toUpperCase();
  if (iso && /^[A-Z]{2}$/.test(iso)) return iso;
  const eid = String(client?.entrepotId || "").trim();
  if (eid && ENTREPOT_ID_TO_ISO2[eid]) return ENTREPOT_ID_TO_ISO2[eid];
  return "";
}

/**
 * Matricule affiché : {ISO2}-{id numérique sur 6 chiffres}. Sans ISO2 : em dash.
 */
export function formatClientMatricule(iso2, id) {
  const iso = String(iso2 || "").trim().toUpperCase();
  const n = Number(id);
  const digits = Number.isFinite(n) ? String(n).padStart(6, "0") : String(id || "").replace(/\D/g, "").padStart(6, "0") || "000000";
  if (!iso || !/^[A-Z]{2}$/.test(iso)) return "—";
  return `${iso}-${digits}`;
}
