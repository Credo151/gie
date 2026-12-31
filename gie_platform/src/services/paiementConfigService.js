/**
 * Configuration des paiements de l'entreprise (modes, comptes, conditions, sécurité).
 * Source de vérité : l'API (/settings/paiement). Copie en mémoire uniquement pour les
 * lectures synchrones : les numéros de compte ne sont plus écrits dans le navigateur.
 * En mode démo sans API, le stockage local reste la seule source.
 */
import authService from "./authService";
import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { operationalCompanyId, operationalScopeHeaders } from "./subsidiaryContext";
import { modeCategorie, modeOperateur } from "../utils/invoicePayment";

const STORAGE_PREFIX = "gie_paiement_config_";
const PAIEMENT_URL = `${API_BASE_URL}/settings/paiement`;
const memoryCache = new Map();

export const EMPTY_PAIEMENT_CONFIG = {
  modes: [],
  passerelles: [],
  comptes: [],
  conditions: [],
  securite: {
    confirmationPin: false,
    doubleValidationVirement: false,
    masquerIban: false,
    journalTentatives: false,
  },
};

export const DEMO_PAIEMENT_CONFIG = {
  modes: [
    {
      id: "mode-especes",
      nom: "Espèces",
      type: "Physique",
      categorie: "Espèces",
      devises: "Toutes",
      statut: "Actif",
    },
    {
      id: "mode-virement",
      nom: "Virement bancaire",
      type: "Bancaire",
      categorie: "Bancaire",
      devises: "XOF, EUR, USD",
      statut: "Actif",
    },
    {
      id: "mode-cheque",
      nom: "Chèque",
      type: "Bancaire",
      categorie: "Chèque",
      ordre: "GIE Platform SARL",
      adresseCheque: "Abidjan, Côte d'Ivoire",
      devises: "XOF",
      statut: "Actif",
    },
    {
      id: "mode-momo-mtn",
      nom: "Mobile Money",
      type: "Électronique",
      categorie: "Mobile Money",
      operateur: "MTN",
      numero: "07 07 00 11 22",
      devises: "XOF",
      statut: "Actif",
    },
    {
      id: "mode-momo-moov",
      nom: "Mobile Money",
      type: "Électronique",
      categorie: "Mobile Money",
      operateur: "Moov",
      numero: "01 01 00 33 44",
      devises: "XOF",
      statut: "Actif",
    },
    {
      id: "mode-momo-orange",
      nom: "Mobile Money",
      type: "Électronique",
      categorie: "Mobile Money",
      operateur: "Orange",
      numero: "07 07 00 55 66",
      devises: "XOF",
      statut: "Actif",
    },
    {
      id: "mode-momo-wave",
      nom: "Mobile Money",
      type: "Électronique",
      categorie: "Mobile Money",
      operateur: "Wave",
      numero: "07 07 00 77 88",
      devises: "XOF",
      statut: "Actif",
    },
  ],
  passerelles: [],
  comptes: [
    {
      id: "bank-sgci",
      banque: "Société Générale",
      agence: "Abidjan Plateau",
      titulaire: "Compte principal",
      pays: "CI",
      codeBanque: "CI008",
      codeGuichet: "01001",
      numero: "012345678901",
      cle: "23",
      iban: "CI43 CI00 8010 0101 2345 6789 0123",
      swift: "SGBFCIAB",
      devise: "XOF",
      statut: "Actif",
    },
    {
      id: "bank-ecobank",
      banque: "Ecobank",
      agence: "Abidjan Marcory",
      titulaire: "Compte opérations",
      pays: "CI",
      codeBanque: "CI041",
      codeGuichet: "01002",
      numero: "078901234567",
      cle: "12",
      iban: "CI72 CI04 1010 0207 8901 2345 6712",
      swift: "ECOCCIAB",
      devise: "XOF",
      statut: "Actif",
    },
  ],
  conditions: [
    {
      id: "cond-comptant",
      nom: "Comptant",
      delai: "Immédiat",
      description: "Paiement à la commande ou à la livraison.",
      statut: "Actif",
    },
    {
      id: "cond-30",
      nom: "Net 30",
      delai: "30 jours",
      description: "Règlement sous 30 jours après facturation.",
      statut: "Actif",
    },
    {
      id: "cond-acompte",
      nom: "Acompte 30 %",
      delai: "À la commande",
      description: "30 % à la commande, solde à la livraison.",
      statut: "Actif",
    },
  ],
  securite: {
    confirmationPin: true,
    doubleValidationVirement: true,
    masquerIban: true,
    journalTentatives: true,
  },
};

function storageKey(companyId) {
  return `${STORAGE_PREFIX}${companyId || "default"}`;
}

function currentCompanyId() {
  return operationalCompanyId() || authService.getUser()?.companyId || "default";
}

function emptyConfig() {
  return structuredClone(EMPTY_PAIEMENT_CONFIG);
}

function normalizeMode(item) {
  if (!item || typeof item !== "object") return item;
  return {
    ...item,
    categorie: modeCategorie(item) || item.categorie || "",
    operateur: modeOperateur(item),
    numero: item.numero || "",
    ordre: item.ordre || "",
    adresseCheque: item.adresseCheque || "",
  };
}

function resolveModes(parsedModes, fallbackModes) {
  const list = Array.isArray(parsedModes) ? parsedModes : fallbackModes;
  return list.map(normalizeMode);
}

function defaultConfig() {
  return emptyConfig();
}

function normalizeConfig(config) {
  const fallback = defaultConfig();
  return {
    ...fallback,
    ...(config || {}),
    modes: resolveModes(config?.modes, fallback.modes),
    passerelles: [],
    comptes: Array.isArray(config?.comptes) ? config.comptes : fallback.comptes,
    conditions: Array.isArray(config?.conditions) ? config.conditions : fallback.conditions,
    securite: { ...fallback.securite, ...(config?.securite || {}) },
  };
}

function readLocal(companyId) {
  try {
    const raw = localStorage.getItem(storageKey(companyId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Lecture synchrone : la dernière configuration chargée (vide avant `loadPaiementConfig`). */
export function getPaiementConfig(companyId = currentCompanyId()) {
  if (USE_MOCK_JSON) return normalizeConfig(readLocal(companyId));
  return normalizeConfig(memoryCache.get(String(companyId)));
}

async function parseResponse(res, fallbackMessage) {
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message || fallbackMessage);
  return data;
}

function putPaiement(config) {
  return fetch(PAIEMENT_URL, {
    method: "PUT",
    headers: operationalScopeHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(config),
  }).then((res) => parseResponse(res, "Enregistrement de la configuration des paiements impossible"));
}

function cache(config, companyId) {
  const next = normalizeConfig(config);
  memoryCache.set(String(companyId), next);
  return next;
}

/**
 * Charge la configuration depuis l'API. Une configuration saisie avant la sauvegarde
 * serveur (stockage local seul) est envoyée une fois, puis effacée du navigateur.
 */
export async function loadPaiementConfig(companyId = currentCompanyId()) {
  if (USE_MOCK_JSON) return getPaiementConfig(companyId);

  let data = await fetch(PAIEMENT_URL, { headers: operationalScopeHeaders() }).then((res) =>
    parseResponse(res, "Configuration des paiements indisponible"),
  );
  const legacy = readLocal(companyId);
  if (legacy) {
    if (!data.configured) data = await putPaiement(normalizeConfig(legacy));
    localStorage.removeItem(storageKey(companyId));
  }
  return cache(data.config, companyId);
}

export async function savePaiementConfig(config, companyId = currentCompanyId()) {
  const next = normalizeConfig(config);
  if (USE_MOCK_JSON) {
    localStorage.setItem(storageKey(companyId), JSON.stringify(next));
    return next;
  }
  const data = await putPaiement(next);
  return cache(data.config, companyId);
}

export function updatePaiementSection(section, value, companyId = currentCompanyId()) {
  const current = getPaiementConfig(companyId);
  return savePaiementConfig({ ...current, [section]: value }, companyId);
}
