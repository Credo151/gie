import {
  ACCESS_NONE,
  ACCESS_READ,
  ACCESS_WRITE,
  COMPANY_PERMISSION_KEYS,
} from "./roles.js";

const ALLOWED_ACTIONS = new Set([
  "consulter",
  "creer",
  "modifier",
  "supprimer",
  "gerer",
  "valider",
  "rejeter",
]);

const MUTATING = new Set(["creer", "modifier", "supprimer", "gerer", "valider", "rejeter"]);
const KEY_PATTERN = /^[a-z]+\.[a-z0-9-]+$/;

export function normalizeGrants(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const grants = {};
  for (const [key, value] of Object.entries(source)) {
    if (!KEY_PATTERN.test(key) || !Array.isArray(value)) continue;
    const accessKey = key.split(".")[0];
    if (!COMPANY_PERMISSION_KEYS.includes(accessKey)) continue;
    const actions = [...new Set(value.filter((action) => ALLOWED_ACTIONS.has(action)))];
    if (actions.length) grants[key] = actions;
  }
  return grants;
}

/** Dictionnaire enregistré : garde les sous-modules vides pour savoir quels modules il couvre. */
export function normalizeCatalog(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const grants = normalizeGrants(source);
  const catalog = {};
  for (const [key, value] of Object.entries(source)) {
    if (!KEY_PATTERN.test(key) || !Array.isArray(value)) continue;
    if (!COMPANY_PERMISSION_KEYS.includes(key.split(".")[0])) continue;
    catalog[key] = grants[key] || [];
  }
  return catalog;
}

/** Ne garde que les actions encore proposées par le dictionnaire. */
export function restrictGrants(raw, catalog) {
  const grants = normalizeGrants(raw);
  if (!catalog) return grants;
  const next = {};
  for (const [key, actions] of Object.entries(grants)) {
    if (!catalog.modules.has(key.split(".")[0])) {
      next[key] = actions;
      continue;
    }
    const kept = actions.filter((action) => (catalog.grants[key] || []).includes(action));
    if (kept.length) next[key] = kept;
  }
  return next;
}

/** Modules dont le catalogue complet ne propose que la consultation. */
const READ_ONLY_MODULES = new Set(["statistiques"]);

/** Plafonne les droits d'un ancien rôle (un niveau par module) au dictionnaire. */
export function restrictLegacyAccess({ permissions, actions }, catalog) {
  if (!catalog) return { permissions, actions };
  const ceiling = deriveAccessFromGrants(catalog.grants);
  const capped = { ...permissions };
  for (const key of COMPANY_PERMISSION_KEYS) {
    if (!catalog.modules.has(key)) continue;
    const max = ceiling.permissions[key];
    if (max === ACCESS_NONE) capped[key] = ACCESS_NONE;
    else if (max === ACCESS_READ && capped[key] === ACCESS_WRITE && !READ_ONLY_MODULES.has(key)) {
      capped[key] = ACCESS_READ;
    }
  }
  const cappedActions = { ...actions };
  if (catalog.modules.has("rh")) {
    for (const key of Object.keys(cappedActions)) {
      cappedActions[key] = Boolean(cappedActions[key] && ceiling.actions[key]);
    }
  }
  return { permissions: capped, actions: cappedActions };
}

export function deriveAccessFromGrants(raw) {
  const grants = normalizeGrants(raw);
  const permissions = Object.fromEntries(
    COMPANY_PERMISSION_KEYS.map((key) => [key, ACCESS_NONE]),
  );
  for (const [key, actions] of Object.entries(grants)) {
    const accessKey = key.split(".")[0];
    const mutating = actions.some((action) => MUTATING.has(action));
    if (mutating) permissions[accessKey] = ACCESS_WRITE;
    else if (permissions[accessKey] !== ACCESS_WRITE) permissions[accessKey] = ACCESS_READ;
  }
  const paie = grants["rh.paie"] || [];
  const charges = grants["rh.charges-sociales"] || [];
  const salaires = grants["rh.impots-salaires"] || [];
  const employes = grants["rh.employes"] || [];
  return {
    grants,
    permissions,
    actions: {
      salaires_voir: paie.length > 0 || charges.length > 0 || salaires.length > 0,
      paie_valider: paie.includes("valider"),
      employes_supprimer: employes.includes("supprimer"),
    },
  };
}
