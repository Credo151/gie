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
