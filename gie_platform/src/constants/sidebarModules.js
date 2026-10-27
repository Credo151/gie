import { ALL_MODULE_KEYS, RH_BASE } from "./routes";
import { USE_MOCK_JSON } from "../services/dataConfig";
import {
  ACCESS_NONE,
  COMPANY_USER_ROLE,
  getCompanyAccessLevel,
} from "./platformRoles";

/**
 * Mapping entrée sidebar / 1er segment d’URL → clé de module.
 * `null` = toujours accessible (dashboard). « parametres » est ouvert à tout
 * le staff sauf aux gestionnaires dont le rôle ne le prévoit pas.
 */
export const SIDEBAR_MODULE_KEY = {
  dashboard: null,
  "gestion-factures": "factures",
  "gestion-produits": "produits",
  crm: "crm",
  "gestion-projets": "projets",
  "gestion-financiere": "finances",
  statistiques: "statistiques",
  administrations: "administrations",
  rh: "rh",
  "ressources-humaines": "rh",
  parametres: "parametres",
};

/** Modules « métier » hors RH — désactivés en déploiement RH-only. */
export const NON_RH_BUSINESS_MODULES = [
  "crm",
  "factures",
  "produits",
  "projets",
  "finances",
  "statistiques",
  "administrations",
];

/**
 * Entrées menu encore stub / coquille vide — masquées pour la démo prospects.
 * Clés = id menu principal ou `to` de sous-menu.
 */
export const DEMO_HIDDEN_SIDEBAR_IDS = new Set([
  "gestion-financiere",
  "statistiques",
]);

export const DEMO_HIDDEN_SUBMENU_TOS = new Set([
  // Produits
  "rendement",
  "fournisseurs",
  "etiquettes",
  // Factures
  "abonnement",
  "note-credit",
  // RH
  "developpement",
  // Administrations (hors clients CRM)
  "gestion-contrats",
  "agendas-rendez-vous",
  "documents-internes",
  // Paramètres
  "configurations-produits",
]);

/** Filtre les stubs coquille vide hors sidebar démo. */
export function filterDemoReadyMenuItems(items) {
  return (items || []).filter((item) => !DEMO_HIDDEN_SIDEBAR_IDS.has(item.id));
}

export function filterDemoReadySubmenuItems(items) {
  return (items || []).filter((item) => !DEMO_HIDDEN_SUBMENU_TOS.has(item.to));
}

/**
 * Modules réellement activés pour l’utilisateur / entreprise.
 * - Mock : tous les modules (démo UI)
 * - API sans liste : `rh` seul (déploiement sûr)
 */
export function resolveEnabledModules(rawModules) {
  if (Array.isArray(rawModules) && rawModules.length > 0) {
    return rawModules.map(String);
  }
  if (USE_MOCK_JSON) {
    return [...ALL_MODULE_KEYS];
  }
  return ["rh"];
}

/**
 * Modules ouverts au compte connecté (liste déjà résolue, « parametres » inclus s'il y a accès).
 * Pour un gestionnaire, l'API ne renvoie que les modules de son rôle : liste vide = aucun module.
 */
export function resolveUserModules(user) {
  if (user?.role === COMPANY_USER_ROLE) {
    const modules = Array.isArray(user.modules) ? user.modules.map(String) : [];
    return getCompanyAccessLevel(user, "parametres") !== ACCESS_NONE
      ? [...modules, "parametres"]
      : modules;
  }
  return [...resolveEnabledModules(user?.modules), "parametres"];
}

/** @param {string[]} enabledModules — résultat de `resolveUserModules` */
export function filterSidebarMenuItems(items, enabledModules) {
  const enabled = new Set(enabledModules);
  return items.filter((item) => {
    const moduleKey = SIDEBAR_MODULE_KEY[item.id];
    if (moduleKey == null) return true;
    return enabled.has(moduleKey);
  });
}

export function getModuleKeyForPathname(pathname) {
  const segment = String(pathname || "")
    .split("/")
    .filter(Boolean)[0];
  if (!segment) return null;
  return SIDEBAR_MODULE_KEY[segment] ?? null;
}

export function isRouteModuleEnabled(pathname, enabledModules) {
  const moduleKey = getModuleKeyForPathname(pathname);
  if (moduleKey == null) return true;
  return enabledModules.includes(moduleKey);
}

/** Accueil entreprise : RH si seul module métier (ou seul rh). */
export function getCompanyDefaultPath(enabledModules) {
  const enabled = enabledModules;
  const hasRh = enabled.includes("rh");
  const hasOtherBusiness = enabled.some((key) =>
    NON_RH_BUSINESS_MODULES.includes(key),
  );
  if (hasRh && !hasOtherBusiness) {
    return `${RH_BASE}/tableau-de-bord`;
  }
  return "/dashboard";
}
