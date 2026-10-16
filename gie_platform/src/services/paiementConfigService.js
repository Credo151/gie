import authService from "./authService";
import { modeCategorie, modeOperateur } from "../utils/invoicePayment";

const STORAGE_PREFIX = "gie_paiement_config_";
const DEMO_COMPANY_ID = 1;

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
      titulaire: "Compte principal",
      numero: "CI93 CI00 0001 0000 0000 0123 456",
      devise: "XOF",
      statut: "Actif",
    },
    {
      id: "bank-ecobank",
      banque: "Ecobank",
      titulaire: "Compte opérations",
      numero: "CI12 EC00 0002 0000 0000 0789 012",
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
  return authService.getUser()?.companyId || "default";
}

function isDemoCompany(companyId) {
  return Number(companyId) === DEMO_COMPANY_ID;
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

function resolveModes(parsedModes, fallbackModes, companyId) {
  const list = Array.isArray(parsedModes) ? parsedModes : fallbackModes;
  const hasLegacyMomo = list.some((item) => item?.id === "mode-momo");
  const hasSplitMomo = list.some((item) =>
    String(item?.id || "").startsWith("mode-momo-"),
  );
  if (isDemoCompany(companyId) && hasLegacyMomo && !hasSplitMomo) {
    return fallbackModes.map(normalizeMode);
  }
  return list.map(normalizeMode);
}

function defaultConfig(companyId) {
  if (isDemoCompany(companyId)) {
    return structuredClone(DEMO_PAIEMENT_CONFIG);
  }
  return emptyConfig();
}

export function getPaiementConfig(companyId = currentCompanyId()) {
  const fallback = defaultConfig(companyId);
  try {
    const raw = localStorage.getItem(storageKey(companyId));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      ...fallback,
      ...parsed,
      modes: resolveModes(parsed.modes, fallback.modes, companyId),
      passerelles: [],
      comptes: Array.isArray(parsed.comptes) ? parsed.comptes : fallback.comptes,
      conditions: Array.isArray(parsed.conditions)
        ? parsed.conditions
        : fallback.conditions,
      securite: { ...fallback.securite, ...(parsed.securite || {}) },
    };
  } catch {
    return fallback;
  }
}

export function savePaiementConfig(config, companyId = currentCompanyId()) {
  const fallback = defaultConfig(companyId);
  const next = {
    ...fallback,
    ...config,
    modes: (Array.isArray(config?.modes) ? config.modes : fallback.modes).map(
      normalizeMode,
    ),
    passerelles: [],
    comptes: Array.isArray(config?.comptes) ? config.comptes : fallback.comptes,
    conditions: Array.isArray(config?.conditions)
      ? config.conditions
      : fallback.conditions,
    securite: { ...fallback.securite, ...(config?.securite || {}) },
  };
  localStorage.setItem(storageKey(companyId), JSON.stringify(next));
  return next;
}

export function updatePaiementSection(section, value, companyId = currentCompanyId()) {
  const current = getPaiementConfig(companyId);
  return savePaiementConfig({ ...current, [section]: value }, companyId);
}
