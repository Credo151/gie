/**
 * Configuration fiscale de l'entreprise (général, taxes, cotisations de paie, mentions).
 * Source de vérité : l'API (/settings/fiscal), qui calcule les bulletins avec.
 * Copie locale en cache pour les lectures synchrones (factures, aperçus) ;
 * en mode démo sans API, le cache local est la seule source.
 */
import authService from "./authService";
import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { getSubsidiaryContext, subsidiaryAwareHeaders } from "./subsidiaryContext";
import {
  RUBRIQUE_NATURES,
  RUBRIQUE_TYPES,
  computePayroll,
  normalizeCotisations,
} from "../utils/payroll";
import {
  isValidBulletinTemplateId,
  resolveBulletinTemplateId,
} from "../payroll/bulletinTemplates";

const STORAGE_PREFIX = "gie_fiscal_config_";
const DEMO_COMPANY_ID = 1;
const FISCAL_URL = `${API_BASE_URL}/settings/fiscal`;

export const EMPTY_FISCAL_CONFIG = {
  general: {
    pays: "",
    devise: "XOF",
    arrondi: "entier",
    arrondiNet: 0,
    numeroFiscal: "",
    codeNaf: "",
    urssaf: "",
    /** Override filiale ; vide = hérite du template du pays. */
    bulletinTemplateId: "",
  },
  taxes: [],
  cotisations: [],
  mentions: {
    facture: "",
    bulletin: "",
  },
};

/** Mode démo sans API (entreprise id=1, basée au Bénin) — entièrement modifiable. */
export const DEMO_FISCAL_CONFIG = {
  general: {
    pays: "Bénin",
    devise: "XOF",
    arrondi: "entier",
    arrondiNet: 0,
    numeroFiscal: "",
    codeNaf: "",
    urssaf: "",
    bulletinTemplateId: "",
  },
  taxes: [
    { id: "bj-tva", nom: "TVA", taux: "18", defaut: "Oui", statut: "Actif" },
    { id: "bj-exo", nom: "Exonéré", taux: "0", defaut: "Non", statut: "Actif" },
  ],
  cotisations: [
    {
      id: "bj-cnss-av",
      nom: "CNSS – Assurance vieillesse",
      nature: "cotisation",
      type: "taux",
      partSalariale: "3.6",
      partPatronale: "6.4",
      statut: "Actif",
    },
    { id: "bj-cnss-pf", nom: "CNSS – Prestations familiales", nature: "cotisation", type: "taux", partSalariale: "0", partPatronale: "9", statut: "Actif" },
    { id: "bj-cnss-rp", nom: "CNSS – Risques professionnels", nature: "cotisation", type: "taux", partSalariale: "0", partPatronale: "1", statut: "Actif" },
    {
      id: "bj-its",
      nom: "ITS",
      nature: "impot",
      type: "bareme",
      assiette: "brut",
      arrondiBase: "millier",
      tranches: [
        { jusqua: 60000, taux: 0 },
        { jusqua: 150000, taux: 10 },
        { jusqua: 250000, taux: 15 },
        { jusqua: 500000, taux: 19 },
        { jusqua: null, taux: 30 },
      ],
      statut: "Actif",
    },
    { id: "bj-vps", nom: "Versement patronal sur salaire (VPS)", nature: "impot", type: "taux", partSalariale: "0", partPatronale: "4", statut: "Actif" },
  ],
  mentions: {
    facture: "",
    bulletin: "",
  },
};

function storageKey(companyId) {
  return `${STORAGE_PREFIX}${companyId || "default"}`;
}

/** Entreprise affichée : filiale consultée par la holding, sinon celle de l'utilisateur. */
function currentCompanyId() {
  return getSubsidiaryContext()?.companyId || authService.getUser()?.companyId || "default";
}

function isDemoCompany(companyId) {
  return Number(companyId) === DEMO_COMPANY_ID;
}

function emptyConfig() {
  return structuredClone(EMPTY_FISCAL_CONFIG);
}

function defaultConfig(companyId) {
  if (isDemoCompany(companyId)) {
    return structuredClone(DEMO_FISCAL_CONFIG);
  }
  return emptyConfig();
}

/** Normalise general.bulletinTemplateId (override optionnel). */
function normalizeGeneral(general = {}) {
  const pays = String(general.pays || "").trim();
  const rawId = String(general.bulletinTemplateId || "").trim();
  return {
    ...EMPTY_FISCAL_CONFIG.general,
    ...general,
    pays,
    bulletinTemplateId: isValidBulletinTemplateId(rawId) ? rawId : "",
  };
}

function normalizeTax(item) {
  if (!item || typeof item !== "object") return item;
  return {
    ...item,
    nom: String(item.nom || "").trim(),
    taux: String(item.taux ?? "0").trim(),
    defaut: item.defaut === "Oui" ? "Oui" : "Non",
    statut: item.statut === "Inactif" ? "Inactif" : "Actif",
  };
}

/** Forme d'affichage / édition ; la validation stricte est faite par le moteur (et l'API). */
function normalizeCotisation(item) {
  if (!item || typeof item !== "object") return item;
  const type = RUBRIQUE_TYPES.includes(item.type) ? item.type : "taux";
  const common = {
    ...item,
    nom: String(item.nom || "").trim(),
    nature: RUBRIQUE_NATURES.includes(item.nature) ? item.nature : type === "bareme" ? "impot" : "cotisation",
    type,
    assiette: item.assiette === "brut_moins_cotisations" ? "brut_moins_cotisations" : "brut",
    statut: item.statut === "Inactif" ? "Inactif" : "Actif",
  };
  if (type === "bareme") {
    return { ...common, tranches: Array.isArray(item.tranches) ? item.tranches : [] };
  }
  if (type === "fixe") {
    return {
      ...common,
      montantSalarial: String(item.montantSalarial ?? "0").trim(),
      montantPatronal: String(item.montantPatronal ?? "0").trim(),
    };
  }
  return {
    ...common,
    partSalariale: String(item.partSalariale ?? "0").trim(),
    partPatronale: String(item.partPatronale ?? "0").trim(),
  };
}

/** Une seule taxe peut être « défaut » ; si plusieurs, on garde la première. */
function ensureSingleDefaultTax(taxes) {
  let found = false;
  return taxes.map((tax) => {
    if (tax.defaut !== "Oui") return { ...tax, defaut: "Non" };
    if (found) return { ...tax, defaut: "Non" };
    found = true;
    return { ...tax, defaut: "Oui" };
  });
}

export function getFiscalConfig(companyId = currentCompanyId()) {
  const fallback = defaultConfig(companyId);
  try {
    const raw = localStorage.getItem(storageKey(companyId));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      ...fallback,
      ...parsed,
      general: normalizeGeneral({ ...fallback.general, ...(parsed.general || {}) }),
      taxes: ensureSingleDefaultTax(
        (Array.isArray(parsed.taxes) ? parsed.taxes : fallback.taxes).map(
          normalizeTax,
        ),
      ),
      cotisations: (
        Array.isArray(parsed.cotisations) ? parsed.cotisations : fallback.cotisations
      ).map(normalizeCotisation),
      mentions: { ...fallback.mentions, ...(parsed.mentions || {}) },
    };
  } catch {
    return fallback;
  }
}

export function saveFiscalConfig(config, companyId = currentCompanyId()) {
  const fallback = defaultConfig(companyId);
  const next = {
    ...fallback,
    ...config,
    general: normalizeGeneral({ ...fallback.general, ...(config?.general || {}) }),
    taxes: ensureSingleDefaultTax(
      (Array.isArray(config?.taxes) ? config.taxes : fallback.taxes).map(
        normalizeTax,
      ),
    ),
    cotisations: (
      Array.isArray(config?.cotisations) ? config.cotisations : fallback.cotisations
    ).map(normalizeCotisation),
    mentions: { ...fallback.mentions, ...(config?.mentions || {}) },
  };
  localStorage.setItem(storageKey(companyId), JSON.stringify(next));
  return next;
}

/** Template effectif (override filiale ou défaut pays). */
export function getResolvedBulletinTemplateId(companyId = currentCompanyId()) {
  const general = getFiscalConfig(companyId).general || {};
  return resolveBulletinTemplateId({
    bulletinTemplateId: general.bulletinTemplateId,
    pays: general.pays,
  });
}

export function updateFiscalSection(section, value, companyId = currentCompanyId()) {
  const current = getFiscalConfig(companyId);
  let nextValue = value;
  if (section === "taxes" && Array.isArray(value)) {
    nextValue = ensureSingleDefaultTax(value.map(normalizeTax));
  }
  return saveFiscalConfig({ ...current, [section]: nextValue }, companyId);
}

export function getActiveTaxes(companyId = currentCompanyId()) {
  return getFiscalConfig(companyId).taxes.filter((t) => t.statut === "Actif");
}

export function getActiveCotisations(companyId = currentCompanyId()) {
  return getFiscalConfig(companyId).cotisations.filter((c) => c.statut === "Actif");
}

/** Taxe par défaut (objet) pour préremplir une ligne. */
export function getDefaultTax(companyId = currentCompanyId()) {
  const taxes = getActiveTaxes(companyId);
  const def = taxes.find((t) => t.defaut === "Oui") || taxes[0] || null;
  if (!def) return { id: "", nom: "", taux: "0" };
  const n = parseFloat(String(def.taux).replace(",", "."));
  return {
    id: def.id,
    nom: def.nom,
    taux: Number.isFinite(n) ? String(n) : "0",
  };
}

/** Taux % par défaut pour une nouvelle ligne de facture (chaîne, ex. "18"). */
export function getDefaultTaxRate(companyId = currentCompanyId()) {
  return getDefaultTax(companyId).taux;
}

/**
 * Mode démo sans API : bulletin calculé avec les rubriques locales.
 * @param {number | { salaireBase: number, elements?: object[] }} input
 */
export function computePayrollFromFiscal(input, companyId = currentCompanyId()) {
  const config = getFiscalConfig(companyId);
  const cotisations = config.cotisations.flatMap((rubrique) => {
    try {
      return normalizeCotisations([rubrique]);
    } catch {
      return [];
    }
  });
  const payroll = computePayroll(input, cotisations, {
    decimales: config.general.arrondi === "2decimales" ? 2 : 0,
    arrondiNet: Number(config.general.arrondiNet) || 0,
  });
  const bulletinTemplateId = resolveBulletinTemplateId({
    bulletinTemplateId: config.general.bulletinTemplateId,
    pays: config.general.pays,
  });

  return {
    ...payroll,
    fiscalSnapshot: {
      cotisations: payroll.lines,
      salaireBase: payroll.salaireBase,
      gains: payroll.gains,
      retenuesEmploye: payroll.retenuesEmploye,
      gainsNonSoumis: payroll.gainsNonSoumis,
      arrondi: payroll.arrondi,
      decimales: payroll.decimales,
      devise: config.general.devise,
      pays: config.general.pays,
      bulletinTemplateId,
    },
  };
}

const API_SOURCE = "api";

function readCachedEntry(companyId) {
  try {
    return JSON.parse(localStorage.getItem(storageKey(companyId)) || "null");
  } catch {
    return null;
  }
}

function cacheFromApi(config, companyId) {
  const saved = saveFiscalConfig(config, companyId);
  localStorage.setItem(storageKey(companyId), JSON.stringify({ ...saved, _source: API_SOURCE }));
  return saved;
}

async function parseResponse(res, fallbackMessage) {
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message || fallbackMessage);
  return data;
}

function putFiscal(config) {
  return fetch(FISCAL_URL, {
    method: "PUT",
    headers: subsidiaryAwareHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(config),
  }).then((res) => parseResponse(res, "Enregistrement de la configuration fiscale impossible"));
}

/**
 * Configuration de l'entreprise depuis l'API (mise en cache local).
 * Les taxes et mentions saisies avant la sauvegarde serveur (cache local seul)
 * sont envoyées une fois ; les cotisations suivent le modèle du pays.
 * @returns {Promise<{ configured: boolean, config: object, presets: object[] }>}
 */
export async function fetchFiscalSettings(companyId = currentCompanyId()) {
  if (USE_MOCK_JSON) return { configured: true, config: getFiscalConfig(companyId), presets: [] };

  let data = await fetch(FISCAL_URL, { headers: subsidiaryAwareHeaders() }).then((res) =>
    parseResponse(res, "Configuration fiscale indisponible"),
  );
  const legacy = readCachedEntry(companyId);
  if (!data.configured && legacy && legacy._source !== API_SOURCE) {
    data = await putFiscal({
      ...data.config,
      taxes: Array.isArray(legacy.taxes) ? legacy.taxes : data.config.taxes,
      mentions: { ...data.config.mentions, ...(legacy.mentions || {}) },
    });
  }
  return { ...data, config: cacheFromApi(data.config, companyId) };
}

/** Rafraîchit le cache (au chargement de l'espace entreprise). */
export function syncFiscalConfig() {
  if (USE_MOCK_JSON || !authService.getUser()?.companyId) return Promise.resolve(null);
  return fetchFiscalSettings();
}

/**
 * Enregistre toute la configuration. Côté API, les bulletins « En attente »
 * sont recalculés (`bulletinsRecalcules`).
 */
export async function saveFiscalSettings(config, companyId = currentCompanyId()) {
  if (USE_MOCK_JSON) {
    return { configured: true, config: saveFiscalConfig(config, companyId), presets: [], bulletinsRecalcules: 0 };
  }
  const data = await putFiscal(config);
  return { ...data, config: cacheFromApi(data.config, companyId) };
}
