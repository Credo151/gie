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
 * Mode démonstration (VITE_DEMO_MODE=true au build).
 * L'entrée par défaut reste /login ; la route interne /connexxionn demeure accessible directement.
 */
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === "true";

/** Page de connexion proposée par défaut (/login partout). */
export const LOGIN_ENTRY = LOGIN;

/** Changement de mot de passe imposé à la première connexion. */
export const CHANGE_PASSWORD = "/changer-mot-de-passe";

/** Définition du mot de passe depuis le lien e-mail (invitation). */
export const SET_PASSWORD = "/definir-mot-de-passe";

/** Mot de passe oublié : e-mail → code à 4 chiffres (ou lien) → nouveau mot de passe. */
export const FORGOT_PASSWORD = "/mot-de-passe-oublie";

/** Confirmation d'un changement d'e-mail depuis le lien reçu sur la nouvelle adresse. */
export const CONFIRM_EMAIL = "/confirmer-email";

/** Ancienne page commerciale publique, désormais redirigée vers la connexion. */
export const ACCUEIL = "/accueil";

/** Inscription entreprise (demande à examiner par le super-admin) */
export const REGISTER = "/inscription";

/** Page publique des offres, alimentée par l'espace super-admin « Offres & tarifs ». */
export const TARIFS = "/tarifs";

/** Site public de Quitus (logiciel comptable associé à GIE). */
export const QUITUS_PRESENTATION = "https://kp-quitus.com/";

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
export const QUITUS_DEPENDENT_MODULES = ["finances"];

export const MODULES_SANS_QUITUS = ALL_MODULE_KEYS.filter(
  (key) => !QUITUS_DEPENDENT_MODULES.includes(key),
);
