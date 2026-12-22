import { IS_LOCAL_API } from "../services/dataConfig";

/** Portail super-admin GIE (toutes ses pages vivent sous /super-admin/…). */
export const SUPER_ADMIN_BASE = "/super-admin";

/** Alias historique : même valeur que SUPER_ADMIN_BASE. */
export const ADMIN_BASE = SUPER_ADMIN_BASE;

/** Espace administrateur d'une entreprise (tableau de bord : /admin/dashboard). */
export const COMPANY_ADMIN_BASE = "/admin";

/**
 * Anciennes adresses, redirigées vers les nouvelles :
 * - /admin/<page> (ancien portail super-admin) → /super-admin/<page>
 * - /dashboard/super-admin → /super-admin/dashboard
 * - /dashboard/admin → /admin/dashboard
 */
export const LEGACY_ADMIN_BASE = COMPANY_ADMIN_BASE;
export const LEGACY_DASHBOARD_SUPER_ADMIN = "/dashboard/super-admin";
export const LEGACY_DASHBOARD_ADMIN = "/dashboard/admin";

/** Espace RH entreprise */
export const RH_BASE = `${COMPANY_ADMIN_BASE}/rh`;

/** Portail collaborateur */
export const EMPLOYEE_BASE = "/mon-espace";

/** Racine historique : redirige vers le tableau de bord entreprise. */
export const DASHBOARD_ROOT = "/dashboard";

/** Tableau de bord administrateur entreprise */
export const DASHBOARD_ADMIN = `${COMPANY_ADMIN_BASE}/dashboard`;

/** Tableau de bord super-admin GIE */
export const DASHBOARD_SUPER_ADMIN = `${SUPER_ADMIN_BASE}/dashboard`;

/** Tableau de bord général entreprise (alias de DASHBOARD_ADMIN) */
export const DASHBOARD = DASHBOARD_ADMIN;

export const LOGIN = "/login";

/** Connexion démo / présentations (interne, non liée depuis l’accueil). */
export const LOGIN_DEMO = "/connexxionn";

/**
 * Déploiement de démonstration (VITE_DEMO_MODE=true au build) : l'entrée du site,
 * les liens « Connexion » et les retours après déconnexion mènent à /connexxionn.
 * En local (API sur localhost), on reste sur /login.
 */
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === "true";

/** Page de connexion proposée par défaut. */
export const LOGIN_ENTRY = IS_LOCAL_API || !DEMO_MODE ? LOGIN : LOGIN_DEMO;

/** Changement de mot de passe imposé à la première connexion. */
export const CHANGE_PASSWORD = "/changer-mot-de-passe";

/** Définition du mot de passe depuis le lien e-mail (invitation). */
export const SET_PASSWORD = "/definir-mot-de-passe";

/** Confirmation d'un changement d'e-mail depuis le lien reçu sur la nouvelle adresse. */
export const CONFIRM_EMAIL = "/confirmer-email";

/** Ancienne page commerciale publique, désormais redirigée vers la connexion. */
export const ACCUEIL = "/accueil";

/** Inscription entreprise (demande à examiner par le super-admin) */
export const REGISTER = "/inscription";

/** Présentation publique de Quitus (comptabilité) — page à créer. */
export const QUITUS_PRESENTATION = "/quitus";

export const MODULE_LABELS = {
  rh: "Ressources Humaines",
  crm: "CRM",
  factures: "Facturation",
  produits: "Gestion produits",
  projets: "Gestion projets",
  finances: "Finance",
  statistiques: "Statistiques",
  administrations: "Administrations",
};

export const ALL_MODULE_KEYS = Object.keys(MODULE_LABELS);

/** Modules disponibles uniquement avec l'offre GIE + Quitus. */
export const QUITUS_DEPENDENT_MODULES = ["factures", "produits", "finances"];

export const MODULES_SANS_QUITUS = ALL_MODULE_KEYS.filter(
  (key) => !QUITUS_DEPENDENT_MODULES.includes(key),
);
