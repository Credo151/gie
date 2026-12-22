/** Super-admin plateforme GIE — PDG / accès complet. */
export const SUPER_ADMIN = "super_admin";

/** Comptabilité / finances plateforme. */
export const GIE_FINANCE = "gie_finance";

/** Support technique / IT plateforme. */
export const GIE_SUPPORT = "gie_support";

/** Direction / opérations plateforme. */
export const GIE_OPS = "gie_ops";

/** Administrateur d'une entreprise cliente. */
export const COMPANY_ADMIN = "company_admin";

/** Gestionnaire RH au sein d'une entreprise. */
export const RH_MANAGER = "rh_manager";

/** Gestionnaire créé par l'administrateur, droits définis par un rôle d'entreprise. */
export const COMPANY_USER = "company_user";

/** Collaborateur — portail employé. */
export const EMPLOYEE = "employee";

/** Ancien rôle admin — traité comme company_admin. */
export const LEGACY_ADMIN = "admin";

/** Staff ayant accès au portail Administration GIE. */
export const PLATFORM_STAFF_ROLES = [
  SUPER_ADMIN,
  GIE_FINANCE,
  GIE_SUPPORT,
  GIE_OPS,
];

/** Accès complet (tous modules + actions critiques) — PDG et Support / IT. */
export const PLATFORM_FULL_ACCESS_ROLES = [SUPER_ADMIN, GIE_SUPPORT];

/** Alias historique — équivalent à PLATFORM_STAFF_ROLES pour l'accès portail. */
export const SUPER_ADMIN_ROLES = PLATFORM_STAFF_ROLES;

/** Rôles assignables aux comptes staff GIE (création). */
export const GIE_ASSIGNABLE_ROLES = [
  SUPER_ADMIN,
  GIE_FINANCE,
  GIE_SUPPORT,
  GIE_OPS,
];

export const GIE_ROLE_LABELS = {
  [SUPER_ADMIN]: "super-admin",
  [GIE_FINANCE]: "Comptabilité / Fiances",
  [GIE_SUPPORT]: "Support technique / IT",
  [GIE_OPS]: "Direction / Operateurs",
};

export const COMPANY_STAFF_ROLES = [
  COMPANY_ADMIN,
  RH_MANAGER,
  LEGACY_ADMIN,
  COMPANY_USER,
];

export const COMPANY_ADMIN_ROLES = [COMPANY_ADMIN, LEGACY_ADMIN];

/**
 * Création / suppression dans les modules métier. Pour COMPANY_USER, le droit
 * « Modification » sur le module est vérifié en amont (requireModuleAccess).
 */
export const COMPANY_MANAGER_ROLES = [...COMPANY_ADMIN_ROLES, COMPANY_USER];

export const ALL_ROLES = [
  SUPER_ADMIN,
  GIE_FINANCE,
  GIE_SUPPORT,
  GIE_OPS,
  COMPANY_ADMIN,
  RH_MANAGER,
  COMPANY_USER,
  EMPLOYEE,
  LEGACY_ADMIN,
];

export const DEFAULT_COMPANY_MODULES = [
  "rh",
  "crm",
  "factures",
  "produits",
  "projets",
  "finances",
  "statistiques",
  "administrations",
];

/**
 * Modules réservés à l'offre « GIE + Quitus ».
 * Sans Quitus, ils restent absents du catalogue client et des routes API.
 * Facturation et produits restent disponibles en « GIE seul ».
 */
export const QUITUS_DEPENDENT_MODULES = ["finances"];

/**
 * Modules toujours inclus dès que l'entreprise a Quitus
 * (demande Quitus+GIE = comptabilité Quitus déjà acquise → Finance visible sur GIE).
 */
export const QUITUS_INCLUDED_MODULES = ["finances"];

export const COMPANY_MODULE_LABELS = {
  rh: "Ressources Humaines",
  crm: "CRM",
  factures: "Facturation",
  produits: "Gestion produits",
  projets: "Gestion projets",
  finances: "Gestion financière",
  statistiques: "Statistiques",
  administrations: "Administrations",
};

/** Filtre les modules selon l'offre (avec / sans Quitus). */
export function sanitizeModulesForOffer(modules, withQuitus) {
  const list = (Array.isArray(modules) ? modules : [])
    .map((key) => String(key || "").trim())
    .filter((key) => DEFAULT_COMPANY_MODULES.includes(key));
  if (withQuitus) {
    return [...new Set([...list, ...QUITUS_INCLUDED_MODULES])];
  }
  return [...new Set(list.filter((key) => !QUITUS_DEPENDENT_MODULES.includes(key)))];
}

export function isQuitusDependentModule(moduleKey) {
  return QUITUS_DEPENDENT_MODULES.includes(String(moduleKey || ""));
}

/** Sections du portail Administration GIE (permissions staff). */
export const PLATFORM_ADMIN_MODULE_KEYS = [
  "dashboard",
  "entreprises",
  "demandes",
  "comptes",
  "modules",
  "finances",
  "utilisateurs-gie",
  "journal",
  "parametres",
];

export const PLATFORM_ADMIN_MODULE_LABELS = {
  dashboard: "Tableau de bord",
  entreprises: "Entreprises",
  demandes: "Demandes",
  comptes: "Comptes",
  modules: "Modules",
  finances: "Finances",
  "utilisateurs-gie": "Utilisateurs et Rôles",
  journal: "Journal d'activité",
  parametres: "Paramètres",
};

export const ACCESS_NONE = "none";
export const ACCESS_READ = "read";
export const ACCESS_WRITE = "write";

/** Modules sur lesquels un rôle d'entreprise donne des droits. */
export const COMPANY_PERMISSION_KEYS = [...DEFAULT_COMPANY_MODULES, "parametres"];

/** Actions sensibles du module RH, accordées une à une dans un rôle d'entreprise. */
export const COMPANY_ACTION_KEYS = ["salaires_voir", "paie_valider", "employes_supprimer"];

/** Préréglages d'accès par rôle (surchargeables à la création). */
export function defaultPermissionsForRole(role) {
  const allWrite = Object.fromEntries(
    PLATFORM_ADMIN_MODULE_KEYS.map((k) => [k, ACCESS_WRITE]),
  );
  if (PLATFORM_FULL_ACCESS_ROLES.includes(role)) return allWrite;

  const base = Object.fromEntries(
    PLATFORM_ADMIN_MODULE_KEYS.map((k) => [k, ACCESS_NONE]),
  );
  base.dashboard = ACCESS_READ;

  if (role === GIE_FINANCE) {
    base.entreprises = ACCESS_READ;
    base.demandes = ACCESS_READ;
    base.finances = ACCESS_WRITE;
    base.comptes = ACCESS_READ;
    base.journal = ACCESS_READ;
  } else if (role === GIE_OPS) {
    base.entreprises = ACCESS_WRITE;
    base.demandes = ACCESS_READ;
    base.comptes = ACCESS_WRITE;
    base.modules = ACCESS_WRITE;
    base.finances = ACCESS_READ;
    base.journal = ACCESS_WRITE;
    base.parametres = ACCESS_READ;
  }

  return base;
}