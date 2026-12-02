/**
 * Catalogue front (démo) — même logique que Quitus : Groupe → Filiale → Société.
 * Remplacé plus tard par GET /quitus/societes (+ métadonnées groupe/filiale).
 */

/** @typedef {'kp-property' | 'kp-group'} GroupeQuitusId */

/**
 * @typedef {object} SocieteQuitusVue
 * @property {string} id
 * @property {string} legalName
 * @property {string} currencyCode
 * @property {string} countryCode
 * @property {GroupeQuitusId | string} groupeId
 * @property {string} groupeLibelle
 * @property {string} filialeCode
 * @property {string} filialeNom
 */

/** Filiales (aligné Quitus `groupesSociete.ts`). */
export const FILIALES_QUITUS = [
  { code: "FR", nom: "France", deviseCode: "EUR" },
  { code: "TG", nom: "Togo", deviseCode: "XOF" },
  { code: "BJ", nom: "Bénin", deviseCode: "XOF" },
  { code: "BF", nom: "Burkina Faso", deviseCode: "XOF" },
  { code: "CI", nom: "Côte d’Ivoire", deviseCode: "XOF" },
  { code: "GH", nom: "Ghana", deviseCode: "GHS" },
  { code: "NE", nom: "Niger", deviseCode: "XOF" },
  { code: "SN", nom: "Sénégal", deviseCode: "XOF" },
  { code: "ML", nom: "Mali", deviseCode: "XOF" },
  { code: "NG", nom: "Nigeria", deviseCode: "NGN" },
];

function filialesQuitusParCodes(codes) {
  const index = new Map(FILIALES_QUITUS.map((f) => [f.code, f]));
  return codes.flatMap((code) => (index.has(code) ? [index.get(code)] : []));
}

/**
 * Groupes → filiales, copie de Quitus (`pages/plateforme/groupesSociete.ts`) :
 * même ordre d'affichage, 10 filiales par groupe.
 * @type {{ id: string, libelle: string, description: string, filiales: { code: string, nom: string, deviseCode: string }[] }[]}
 */
export const GROUPES_QUITUS = [
  {
    id: "kp-property",
    libelle: "Kp-Property",
    description: "Périmètre immobilier et filiales associées.",
    filiales: filialesQuitusParCodes([
      "FR", "TG", "BJ", "BF", "CI", "GH", "NE", "SN", "ML", "NG",
    ]),
  },
  {
    id: "kp-group",
    libelle: "Kp-Group",
    description: "Périmètre holding et filiales du groupe.",
    filiales: filialesQuitusParCodes([
      "FR", "CI", "SN", "ML", "BJ", "TG", "BF", "GH", "NE", "NG",
    ]),
  },
];

/** @type {Record<string, string>} */
export const GROUPES_QUITUS_LIBELLES = {
  "kp-group": "Kp-Group",
  "kp-property": "Kp-Property",
};

/** Même clé que Quitus (front d’abord) — utile si le même navigateur a créé la société. */
const CLE_APPARTENANCES_GROUPE = "quitus.groupes.appartenances";

/** @type {SocieteQuitusVue[]} */
export const SOCIETES_QUITUS_MOCK = [
  {
    id: "mock-kp-group-fr-maycark",
    legalName: "maycark",
    currencyCode: "EUR",
    countryCode: "FR",
    groupeId: "kp-group",
    groupeLibelle: "Kp-Group",
    filialeCode: "FR",
    filialeNom: "France",
  },
  {
    id: "mock-kp-group-ci-diallo",
    legalName: "DIALLO SOCIETY",
    currencyCode: "XOF",
    countryCode: "CI",
    groupeId: "kp-group",
    groupeLibelle: "Kp-Group",
    filialeCode: "CI",
    filialeNom: "Côte d’Ivoire",
  },
  {
    id: "mock-kp-property-tg-compay",
    legalName: "compay",
    currencyCode: "XOF",
    countryCode: "TG",
    groupeId: "kp-property",
    groupeLibelle: "Kp-Property",
    filialeCode: "TG",
    filialeNom: "Togo",
  },
  {
    id: "mock-kp-property-bj-entreprise01",
    legalName: "entreprise 01",
    currencyCode: "XOF",
    countryCode: "BJ",
    groupeId: "kp-property",
    groupeLibelle: "Kp-Property",
    filialeCode: "BJ",
    filialeNom: "Bénin",
  },
];

export function nomFilialeQuitus(code) {
  const c = String(code || "").toUpperCase();
  if (!c) return "";
  return FILIALES_QUITUS.find((f) => f.code === c)?.nom || c;
}

export function libelleGroupeQuitus(groupeId) {
  const id = String(groupeId || "");
  return GROUPES_QUITUS_LIBELLES[id] || "";
}

function lireAppartenanceGroupeQuitus(societeId) {
  if (!societeId || typeof window === "undefined") return "";
  try {
    const brut = window.localStorage.getItem(CLE_APPARTENANCES_GROUPE);
    if (!brut) return "";
    const lu = JSON.parse(brut);
    if (!lu || typeof lu !== "object") return "";
    const id = lu[String(societeId)];
    return id === "kp-group" || id === "kp-property" ? id : "";
  } catch {
    return "";
  }
}

function trouverMockParNom(legalName) {
  const cle = String(legalName || "")
    .trim()
    .toLowerCase();
  if (!cle) return null;
  return (
    SOCIETES_QUITUS_MOCK.find(
      (s) => String(s.legalName || "").trim().toLowerCase() === cle,
    ) || null
  );
}

/**
 * Enrichit une société API brute avec le catalogue mock / appartenances Quitus.
 * @param {{ id?: string, legal_name?: string, nom?: string, name?: string, currency_code?: string, country_code?: string, groupe_id?: string, groupe_libelle?: string }} brute
 * @returns {SocieteQuitusVue}
 */
export function normaliserSocieteQuitus(brute) {
  const id = String(brute?.id || "");
  const depuisMockId = SOCIETES_QUITUS_MOCK.find((s) => s.id === id);
  if (depuisMockId) return { ...depuisMockId };

  const legalName = brute?.legal_name || brute?.nom || brute?.name || "Société";
  const depuisMockNom = trouverMockParNom(legalName);

  const countryCode = String(
    brute?.country_code || depuisMockNom?.countryCode || "",
  ).toUpperCase();

  const appartenanceId = lireAppartenanceGroupeQuitus(id);
  const groupeId =
    String(brute?.groupe_id || "").trim() ||
    appartenanceId ||
    depuisMockNom?.groupeId ||
    "kp-group";

  const groupeLibelle =
    String(brute?.groupe_libelle || "").trim() ||
    libelleGroupeQuitus(groupeId) ||
    depuisMockNom?.groupeLibelle ||
    "";

  return {
    id,
    legalName,
    currencyCode:
      brute?.currency_code ||
      depuisMockNom?.currencyCode ||
      FILIALES_QUITUS.find((f) => f.code === countryCode)?.deviseCode ||
      "EUR",
    countryCode,
    groupeId,
    groupeLibelle,
    filialeCode: countryCode || depuisMockNom?.filialeCode || "",
    filialeNom:
      nomFilialeQuitus(countryCode) ||
      depuisMockNom?.filialeNom ||
      countryCode ||
      "—",
  };
}

/**
 * Complète un lien déjà stocké si groupe / filiale manquent.
 * @param {import('./quitusLinkService').LienQuitus | object | null} lien
 */
export function enrichirLienQuitus(lien) {
  if (!lien || typeof lien !== "object" || !lien.societeId) return lien;

  const countryCode = String(lien.countryCode || lien.filialeCode || "").toUpperCase();
  const depuisMockNom = trouverMockParNom(lien.legalName);
  const appartenanceId = lireAppartenanceGroupeQuitus(lien.societeId);

  const groupeId =
    String(lien.groupeId || "").trim() ||
    appartenanceId ||
    depuisMockNom?.groupeId ||
    "kp-group";

  const groupeLibelle =
    String(lien.groupeLibelle || "").trim() ||
    libelleGroupeQuitus(groupeId) ||
    depuisMockNom?.groupeLibelle ||
    "";

  const filialeCode = countryCode || String(lien.filialeCode || "").toUpperCase();
  const filialeNom =
    (lien.filialeNom && lien.filialeNom !== filialeCode
      ? String(lien.filialeNom)
      : "") ||
    nomFilialeQuitus(filialeCode) ||
    depuisMockNom?.filialeNom ||
    filialeCode ||
    "";

  return {
    ...lien,
    countryCode: filialeCode || String(lien.countryCode || ""),
    groupeId,
    groupeLibelle,
    filialeCode,
    filialeNom,
  };
}
