/** Rôles staff plateforme GIE (portail Administration). */
export const SUPER_ADMIN_ROLE = "super_admin";
export const GIE_FINANCE_ROLE = "gie_finance";
export const GIE_SUPPORT_ROLE = "gie_support";
export const GIE_OPS_ROLE = "gie_ops";

export const PLATFORM_STAFF_ROLES = [
  SUPER_ADMIN_ROLE,
  GIE_FINANCE_ROLE,
  GIE_SUPPORT_ROLE,
  GIE_OPS_ROLE,
];

/** Accès complet — PDG et Support / IT. */
export const PLATFORM_FULL_ACCESS_ROLES = [
  SUPER_ADMIN_ROLE,
  GIE_SUPPORT_ROLE,
];

/** Alias historique. */
export const SUPER_ADMIN_ROLES = PLATFORM_STAFF_ROLES;

export const GIE_ASSIGNABLE_ROLES = [
  {
    value: SUPER_ADMIN_ROLE,
    label: "Super-admin PDG (Acces complet)",
  },
  {
    value: GIE_OPS_ROLE,
    label: "Direction / Operateurs",
  },
  {
    value: GIE_FINANCE_ROLE,
    label: "Comptabilité / Fiances",
  },
  {
    value: GIE_SUPPORT_ROLE,
    label: "Support technique / IT",
  },
];

/** Libellés courts (badges, sidebar, listes). */
export const GIE_ROLE_LABELS = {
  [SUPER_ADMIN_ROLE]: "super-admin",
  [GIE_OPS_ROLE]: "Direction / Operateurs",
  [GIE_FINANCE_ROLE]: "Comptabilité / Fiances",
  [GIE_SUPPORT_ROLE]: "Support technique / IT",
};

export const COMPANY_ADMIN_ROLE = "company_admin";
export const RH_MANAGER_ROLE = "rh_manager";
export const EMPLOYEE_ROLE = "employee";
export const LEGACY_ADMIN_ROLE = "admin";
/** Gestionnaire créé par l'admin entreprise, droits définis par un rôle de l'entreprise. */
export const COMPANY_USER_ROLE = "company_user";

export const COMPANY_STAFF_ROLES = [
  COMPANY_ADMIN_ROLE,
  RH_MANAGER_ROLE,
  LEGACY_ADMIN_ROLE,
  COMPANY_USER_ROLE,
];

export const COMPANY_ADMIN_ROLES = [
  COMPANY_ADMIN_ROLE,
  LEGACY_ADMIN_ROLE,
];

/** Sections du portail Administration (permissions staff). */
export const PLATFORM_ADMIN_MODULES = [
  { key: "dashboard", label: "Tableau de bord" },
  { key: "entreprises", label: "Entreprises" },
  { key: "demandes", label: "Demandes" },
  { key: "modules", label: "Modules" },
  { key: "finances", label: "Finances" },
  { key: "utilisateurs-gie", label: "Utilisateurs et Rôles" },
  { key: "journal", label: "Journal d'activité" },
  { key: "parametres", label: "Paramètres" },
];

export const ACCESS_NONE = "none";
export const ACCESS_READ = "read";
export const ACCESS_WRITE = "write";

/** Niveaux d'accès aux modules (portail super-admin et rôles de l'espace entreprise). */
export const ACCESS_LEVEL_OPTIONS = [
  { value: ACCESS_WRITE, label: "Accès total" },
  { value: ACCESS_READ, label: "Accès partiel" },
  { value: ACCESS_NONE, label: "Aucun accès" },
];

export const ACCESS_LEVEL_HINT =
  "Accès total : voir et modifier · Accès partiel : consulter uniquement · Aucun accès : module masqué.";

export function defaultPermissionsForRole(role) {
  const keys = PLATFORM_ADMIN_MODULES.map((m) => m.key);
  const allWrite = Object.fromEntries(keys.map((k) => [k, ACCESS_WRITE]));
  if (PLATFORM_FULL_ACCESS_ROLES.includes(role)) return allWrite;

  const base = Object.fromEntries(keys.map((k) => [k, ACCESS_NONE]));
  base.dashboard = ACCESS_READ;

  if (role === GIE_FINANCE_ROLE) {
    base.entreprises = ACCESS_READ;
    base.demandes = ACCESS_READ;
    base.finances = ACCESS_WRITE;
    base.journal = ACCESS_READ;
  } else if (role === GIE_OPS_ROLE) {
    base.entreprises = ACCESS_WRITE;
    base.demandes = ACCESS_READ;
    base.modules = ACCESS_WRITE;
    base.finances = ACCESS_READ;
    base.journal = ACCESS_WRITE;
    base.parametres = ACCESS_READ;
  }

  return base;
}

export function canAccessAdminModule(user, moduleKey, needWrite = false) {
  if (!user) return false;
  if (PLATFORM_FULL_ACCESS_ROLES.includes(user.role)) return true;

  const matches = (key) => {
    const level = user.permissions?.[key] || ACCESS_NONE;
    if (needWrite) return level === ACCESS_WRITE;
    return level === ACCESS_READ || level === ACCESS_WRITE;
  };

  if (moduleKey === "entreprises") {
    return matches("entreprises") || matches("comptes");
  }
  return matches(moduleKey);
}

/** Modules attribuables dans un rôle d'entreprise (clés `company_modules` + paramètres). */
export const COMPANY_PERMISSION_LABELS = {
  rh: "Ressources Humaines",
  crm: "CRM",
  factures: "Facturation",
  produits: "Gestion produits",
  projets: "Gestion projets",
  finances: "Gestion financière",
  statistiques: "Statistiques",
  administrations: "Administrations",
  parametres: "Paramètres",
};

/** Modèles proposés à la création d'un rôle (limités ensuite aux modules activés). */
export const COMPANY_ROLE_PRESETS = [
  {
    id: "assistant-rh",
    name: "Assistant RH",
    description: "Gère le personnel au quotidien (employés, congés, présences, documents).",
    permissions: { rh: ACCESS_WRITE },
  },
  {
    id: "finance",
    name: "Finance",
    description: "Facturation et suivi financier, consultation RH.",
    permissions: {
      factures: ACCESS_WRITE,
      finances: ACCESS_WRITE,
      rh: ACCESS_READ,
      parametres: ACCESS_READ,
    },
  },
  {
    id: "lecture",
    name: "Consultation",
    description: "Accès partiel (consultation uniquement) aux modules de l'entreprise.",
    permissions: Object.fromEntries(
      Object.keys(COMPANY_PERMISSION_LABELS).map((key) => [key, ACCESS_READ]),
    ),
  },
];

/**
 * Niveau d'accès d'un compte entreprise à un module.
 * Admin et responsable RH : accès complet ; gestionnaire : selon son rôle.
 */
export function getCompanyAccessLevel(user, moduleKey) {
  if (!user) return ACCESS_NONE;
  if (user.role !== COMPANY_USER_ROLE) return ACCESS_WRITE;
  return user.companyPermissions?.[moduleKey] || ACCESS_NONE;
}

export function hasPlatformFullAccess(user) {
  return user?.role && PLATFORM_FULL_ACCESS_ROLES.includes(user.role);
}