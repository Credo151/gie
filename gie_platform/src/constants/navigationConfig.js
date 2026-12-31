/**
 * Source unique du menu latéral + titres Topbar.
 * Sidebar et MainLayout consomment cette config (pas de listes dupliquées).
 * Icônes = composants Lucide (ligne, currentColor).
 */

import {
  LayoutDashboard,
  FileText,
  Briefcase,
  Users,
  FolderKanban,
  Wallet,
  BarChart3,
  Building2,
  UserRound,
  Settings,
  Package,
  ArrowLeftRight,
  Tags,
  Warehouse,
  ClipboardList,
  TrendingUp,
  Truck,
  Tag,
  UserPlus,
  Contact,
  UsersRound,
  LifeBuoy,
  Ticket,
  BadgePercent,
  CreditCard,
  Receipt,
  CalendarDays,
  FileStack,
  Building,
  SlidersHorizontal,
  Landmark,
  Scale,
  HandCoins,
  Percent,
  FileCheck,
  Banknote,
  CalendarClock,
  Palette,
  Shield,
} from "lucide-react";
import {
  canManageNominations,
  canShowGroupView,
  canViewActivityJournal,
} from "./companyTypes";
import { isCompanyAdmin, isEmployee } from "../utils/authRedirect";
import { canCompanyAction } from "./platformRoles";
import { canCompanyGrant } from "../utils/companyGrants";
import {
  filterDemoReadyMenuItems,
  filterDemoReadySubmenuItems,
  filterSidebarMenuItems,
} from "./sidebarModules";

/**
 * @typedef {{ to: string, label: string, title?: string, icon?: import("lucide-react").LucideIcon, submenu?: Array<{to: string, label: string, title?: string}>, requireGroupView?: boolean, requireAction?: string }} NavChild
 * @typedef {{ id: string, label: string, icon: import("lucide-react").LucideIcon, basePath: string, aliases?: string[], children?: NavChild[] | null }} NavModule
 */

/** @type {NavModule[]} */
export const NAVIGATION_MODULES = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    basePath: "/admin/dashboard",
    children: null,
  },
  {
    id: "gestion-factures",
    label: "Gestions factures",
    icon: FileText,
    basePath: "/admin/gestion-factures",
    children: [
      {
        to: "factures",
        label: "Factures",
        icon: FileText,
        submenu: [
          { to: "nouvelle", label: "Nouvelle factures" },
          { to: "gerer", label: "Gérer les factures" },
        ],
      },
      {
        to: "codes-promo",
        label: "Code promotionnels",
        icon: BadgePercent,
      },
      { to: "abonnement", label: "Abonnement", icon: CreditCard },
      { to: "note-credit", label: "Note de crédit", icon: Receipt },
    ],
  },
  {
    id: "gestion-produits",
    label: "Gestion produits",
    icon: Briefcase,
    basePath: "/admin/gestion-produits",
    children: [
      { to: "produits", label: "Produits", icon: Package },
      { to: "transferts", label: "Transferts", icon: ArrowLeftRight },
      { to: "categories", label: "Catégories", icon: Tags },
      { to: "entrepots", label: "Entrepôts", icon: Warehouse },
      {
        to: "bons-de-commande",
        label: "Bons de commande",
        icon: ClipboardList,
      },
      { to: "rendement", label: "Rendement", icon: TrendingUp },
      { to: "fournisseurs", label: "Fournisseurs", icon: Truck },
      { to: "etiquettes", label: "Étiquettes", icon: Tag },
    ],
  },
  {
    id: "crm",
    label: "CRM",
    icon: Users,
    basePath: "/admin/crm",
    children: [
      { to: "nouveau-client", label: "Nouveau client", icon: UserPlus },
      { to: "clients", label: "Gérer les clients", icon: Contact },
      { to: "groupes", label: "Groupes de clients", icon: UsersRound },
      { to: "tickets", label: "Tickets d'assistance", icon: LifeBuoy },
    ],
  },
  {
    id: "gestion-projets",
    label: "Gestion projets",
    icon: FolderKanban,
    basePath: "/admin/gestion-projets",
    children: null,
  },
  {
    id: "comptabilite",
    label: "Finance",
    icon: Wallet,
    basePath: "/admin/comptabilite",
    aliases: ["gestion-financiere"],
    children: [
      {
        to: "tableau-de-bord",
        label: "Tableau de bord",
        title: "Tableau de bord comptabilité",
        icon: BarChart3,
      },
      { to: "clients", label: "Clients", icon: Contact },
      { to: "fournisseurs", label: "Fournisseurs", icon: Truck },
      { to: "etats", label: "États", icon: Ticket },
    ],
  },
  {
    id: "statistiques",
    label: "Statistiques",
    icon: BarChart3,
    basePath: "/admin/statistiques",
    children: null,
  },
  {
    id: "administrations",
    label: "Administrations",
    icon: Building2,
    basePath: "/admin/administrations",
    children: [
      {
        to: "gestion-contrats",
        label: "Gestion des contrats",
        icon: FileStack,
        requireGrant: "administrations.gestion-contrats",
      },
      {
        to: "agendas-rendez-vous",
        label: "Agendas et rendez-vous",
        icon: CalendarDays,
        requireGrant: "administrations.agendas-rendez-vous",
      },
      {
        to: "documents-internes",
        label: "Documents internes",
        icon: FileText,
        requireGrant: "administrations.documents-internes",
      },
    ],
  },
  {
    id: "rh",
    label: "Ressources Humaines",
    icon: UserRound,
    basePath: "/admin/rh",
    aliases: ["ressources-humaines"],
    children: [
      {
        to: "tableau-de-bord",
        label: "Tableau de bord RH",
        title: "Tableau de bord RH",
        icon: LayoutDashboard,
      },
      {
        to: "vue-groupe",
        label: "Vue groupe",
        icon: Building2,
        requireGroupView: true,
      },
      { to: "employes", label: "Employés", icon: Users },
      { to: "departements", label: "Départements", icon: Building },
      { to: "paie", label: "Paie", icon: Wallet, requireAction: "salaires_voir" },
      { to: "presences", label: "Présences", icon: ClipboardList },
      { to: "conges", label: "Congés", icon: CalendarDays },
      { to: "recrutement", label: "Recrutement", icon: UserPlus },
      { to: "documents-rh", label: "Documents RH", icon: FileStack },
      { to: "performances", label: "Performances", icon: TrendingUp },
      { to: "developpement", label: "Développement", icon: SlidersHorizontal },
    ],
  },
  {
    id: "impots",
    label: "Impôts",
    icon: Scale,
    basePath: "/admin/impots",
    children: [
      {
        to: "tableau-de-bord",
        label: "Tableau de bord",
        title: "Tableau de bord fiscal",
        icon: LayoutDashboard,
      },
      {
        to: "charges-sociales",
        label: "Charges sociales",
        icon: HandCoins,
        requireAction: "salaires_voir",
      },
      {
        to: "impots-salaires",
        label: "Impôts sur salaires",
        icon: Wallet,
        requireAction: "salaires_voir",
      },
      { to: "taxes-ventes", label: "Taxes sur les ventes", icon: Percent },
      { to: "autres-impots", label: "Autres impôts et taxes", icon: Landmark },
      { to: "declarations", label: "Déclarations", icon: FileCheck },
      { to: "paiements", label: "Paiements", icon: Banknote },
      { to: "echeancier", label: "Échéancier", icon: CalendarClock },
    ],
  },
  {
    id: "dictionnaire-permissions",
    label: "Dictionnaire de permission",
    icon: Shield,
    basePath: "/admin/dictionnaire-permissions",
    children: null,
  },
  {
    id: "gestion-roles",
    label: "Gestion des rôles",
    icon: SlidersHorizontal,
    basePath: "/admin/gestion-roles",
    children: null,
  },
  {
    id: "gestion-utilisateurs",
    label: "Gestion des Utilisateurs",
    icon: Users,
    basePath: "/admin/gestion-utilisateurs",
    children: null,
  },
  {
    id: "journal-activite",
    label: "Journal d'activité",
    icon: ClipboardList,
    basePath: "/admin/journal-activite",
    children: null,
  },
  {
    id: "parametres",
    label: "Paramètres",
    icon: Settings,
    basePath: "/admin/parametres",
    children: [
      { to: "entreprise", label: "Entreprise", icon: Building2 },
      {
        to: "configurations-produits",
        label: "Configurations Produits",
        icon: Package,
      },
      {
        to: "configurations-paiements",
        label: "Configurations Paiements",
        icon: Landmark,
      },
      {
        to: "configurations-fiscales",
        label: "Configurations Fiscales",
        icon: Receipt,
      },
      { to: "apparence", label: "Apparence", icon: Palette },
    ],
  },
];

const MODULE_BY_SEGMENT = (() => {
  /** @type {Record<string, NavModule>} */
  const map = {};
  for (const mod of NAVIGATION_MODULES) {
    map[mod.id] = mod;
    for (const alias of mod.aliases || []) {
      map[alias] = mod;
    }
  }
  return map;
})();

export const MODULES_WITH_SUBMENU = NAVIGATION_MODULES.filter(
  (mod) => Array.isArray(mod.children) && mod.children.length > 0,
).flatMap((mod) => [mod.id, ...(mod.aliases || [])]);

/**
 * @param {string} segment
 * @returns {NavModule | undefined}
 */
export function resolveNavModule(segment) {
  const key = String(segment || "dashboard").toLowerCase();
  return MODULE_BY_SEGMENT[key];
}

/**
 * @param {unknown} user
 * @param {string[] | undefined} enabledModules
 */
export function getNavigationMenuItems(user, enabledModules) {
  const raw = NAVIGATION_MODULES.map((mod) => ({
    id: mod.id,
    label: mod.label,
    icon: mod.icon,
    hasSubmenu: Array.isArray(mod.children) && mod.children.length > 0,
    basePath: mod.basePath,
  }));

  return filterDemoReadyMenuItems(
    filterSidebarMenuItems(raw, enabledModules).filter((item) => {
      if (item.id === "gestion-utilisateurs") {
        return isCompanyAdmin(user) || canManageNominations(user);
      }
      if (item.id === "gestion-roles" || item.id === "dictionnaire-permissions") {
        return isCompanyAdmin(user);
      }
      if (item.id === "journal-activite") return canViewActivityJournal(user);
      if (item.id === "dashboard") return !isEmployee(user);
      return true;
    }),
  );
}

/**
 * @param {string} moduleId
 * @param {{ user?: unknown }} [options]
 * @returns {{ items: NavChild[], basePath: string } | null}
 */
export function getSubmenuConfig(moduleId, options = {}) {
  const mod = resolveNavModule(moduleId);
  if (!mod || !Array.isArray(mod.children) || mod.children.length === 0) {
    return null;
  }

  const showGroup = canShowGroupView(options.user);
  const children = mod.children.filter((child) => {
    if (!(!child.requireGroupView || showGroup)) return false;
    if (child.requireAction && !canCompanyAction(options.user, child.requireAction)) {
      return false;
    }
    if (child.requireGrant && !canCompanyGrant(options.user, child.requireGrant, "consulter")) {
      return false;
    }
    return true;
  });

  return {
    basePath: mod.basePath,
    items: filterDemoReadySubmenuItems(children),
  };
}

function humanizeSegment(segment) {
  const s = String(segment || "");
  if (!s) return "Dashboard";
  return (s.charAt(0).toUpperCase() + s.slice(1)).replace(/-/g, " ");
}

function childTitle(child) {
  return child.title || child.label;
}

/**
 * Titre Topbar à partir du pathname (même source que le menu).
 * @param {string} pathname
 */
export function getPageTitle(pathname) {
  const parts = String(pathname || "")
    .replace(/^\/+/g, "")
    .split("/")
    .filter(Boolean);
  // Espace entreprise : /admin/crm/clients → on ignore le préfixe « admin ».
  if (parts[0] === "admin") parts.shift();
  const segment = parts[0] || "dashboard";
  const mod = resolveNavModule(segment);

  if (!mod) {
    return humanizeSegment(segment);
  }

  if (parts.length <= 1) {
    const indexChild = mod.children?.find((c) => c.to === "tableau-de-bord");
    if (indexChild) return childTitle(indexChild);
    return mod.label;
  }

  const childKey = parts[1];
  const child = mod.children?.find((c) => c.to === childKey);
  if (!child) {
    return mod.label;
  }

  if (parts.length >= 3 && Array.isArray(child.submenu)) {
    const nested = child.submenu.find((s) => s.to === parts[2]);
    if (nested) return nested.title || nested.label;
  }

  return childTitle(child);
}
