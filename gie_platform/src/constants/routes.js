/** Portail super-admin GIE */
export const ADMIN_BASE = "/admin";

/** Espace RH entreprise */
export const RH_BASE = "/rh";

/** Portail collaborateur */
export const EMPLOYEE_BASE = "/mon-espace";

/** Racine historique : redirige vers le tableau de bord entreprise. */
export const DASHBOARD_ROOT = "/dashboard";

/** Tableau de bord administrateur entreprise */
export const DASHBOARD_ADMIN = "/dashboard/admin";

/** Tableau de bord super-admin GIE */
export const DASHBOARD_SUPER_ADMIN = "/dashboard/super-admin";

/** Tableau de bord général entreprise (alias de DASHBOARD_ADMIN) */
export const DASHBOARD = DASHBOARD_ADMIN;

export const LOGIN = "/login";

/** Connexion démo / présentations (interne, non liée depuis l’accueil). */
export const LOGIN_DEMO = "/connexxionn";

/**
 * Déploiement de démonstration (VITE_DEMO_MODE=true au build) : l'entrée du site,
 * les liens « Connexion » et les retours après déconnexion mènent à /connexxionn.
 */
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === "true";

/** Page de connexion proposée par défaut. */
export const LOGIN_ENTRY = DEMO_MODE ? LOGIN_DEMO : LOGIN;

/** Changement de mot de passe imposé à la première connexion. */
export const CHANGE_PASSWORD = "/changer-mot-de-passe";

/** Page commerciale publique */
export const ACCUEIL = "/accueil";

/** Inscription entreprise (demande à examiner par le super-admin) */
export const REGISTER = "/inscription";

export const MODULE_LABELS = {
  rh: "Ressources Humaines",
  crm: "CRM",
  factures: "Facturation",
  produits: "Gestion produits",
  projets: "Gestion projets",
  finances: "Comptabilité",
  statistiques: "Statistiques",
  administrations: "Administrations",
};

export const ALL_MODULE_KEYS = Object.keys(MODULE_LABELS);
