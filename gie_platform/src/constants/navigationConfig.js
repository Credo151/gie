/**
 * Source unique du menu latéral + titres Topbar.
 * Sidebar et MainLayout consomment cette config (pas de listes dupliquées).
 */

import {
  SvgDashboard,
  SvgGestionProduit,
  SvgCommun,
  SvgGestionFactures,
  SvgCRM,
  SvgProduits,
  SvgTransferts,
  SvgCategories,
  SvgEntrepots,
  SvgBonsDeCommande,
  SvgRendement,
  SvgFournisseurs,
  SvgEtiquettes,
  SvgCrmNouveauClient,
  SvgCrmGererClients,
  SvgCrmGroupesClients,
  SvgCrmTickets,
  SvgSubmenuRh,
  SvgProjets,
  SvgComptabilite,
  SvgStatistiques,
  SvgAdministrations,
  SvgRh,
  SvgParametres,
} from "../components/icons/SidebarIcons";
import { canShowGroupView } from "./companyTypes";
import {
  filterDemoReadyMenuItems,
  filterDemoReadySubmenuItems,
  filterSidebarMenuItems,
} from "./sidebarModules";

/**
 * @typedef {{ to: string, label: string, title?: string, icon?: unknown, submenu?: Array<{to: string, label: string, title?: string}>, requireGroupView?: boolean }} NavChild
 * @typedef {{ id: string, label: string, icon: unknown, basePath: string, aliases?: string[], children?: NavChild[] | null }} NavModule
 */

/** @type {NavModule[]} */
export const NAVIGATION_MODULES = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: SvgDashboard,
    basePath: "/dashboard",
    children: null,
  },
  {
    id: "gestion-factures",
    label: "Gestions factures",
    icon: SvgGestionFactures,
    basePath: "/gestion-factures",
    children: [
      {
        to: "factures",
        label: "Factures",
        icon: SvgGestionFactures,
        submenu: [
          { to: "nouvelle", label: "Nouvelle factures" },
          { to: "gerer", label: "Gérer les factures" },
        ],
      },
      {
        to: "codes-promo",
        label: "Code promotionnels",
        icon: SvgGestionFactures,
      },
      { to: "abonnement", label: "Abonnement", icon: SvgGestionFactures },
      { to: "note-credit", label: "Note de crédit", icon: SvgGestionFactures },
    ],
  },
  {
    id: "gestion-produits",
    label: "Gestion produits",
    icon: SvgGestionProduit,
    basePath: "/gestion-produits",
    children: [
      { to: "produits", label: "Produits", icon: SvgProduits },
      { to: "transferts", label: "Transferts", icon: SvgTransferts },
      { to: "categories", label: "Catégories", icon: SvgCategories },
      { to: "entrepots", label: "Entrepôts", icon: SvgEntrepots },
      {
        to: "bons-de-commande",
        label: "Bons de commande",
        icon: SvgBonsDeCommande,
      },
      { to: "rendement", label: "Rendement", icon: SvgRendement },
      { to: "fournisseurs", label: "Fournisseurs", icon: SvgFournisseurs },
      { to: "etiquettes", label: "Étiquettes", icon: SvgEtiquettes },
    ],
  },
  {
    id: "crm",
    label: "CRM",
    icon: SvgCRM,
    basePath: "/crm",
    children: [
      {
        to: "nouveau-client",
        label: "Nouveau client",
        icon: SvgCrmNouveauClient,
      },
      { to: "clients", label: "Gérer les clients", icon: SvgCrmGererClients },
      { to: "groupes", label: "Groupes de clients", icon: SvgCrmGroupesClients },
      { to: "tickets", label: "Tickets d'assistance", icon: SvgCrmTickets },
    ],
  },
  {
    id: "gestion-projets",
    label: "Gestion projets",
    icon: SvgProjets,
    basePath: "/gestion-projets",
    children: null,
  },
  {
    id: "comptabilite",
    label: "Comptabilité",
    icon: SvgComptabilite,
    basePath: "/comptabilite",
    aliases: ["gestion-financiere"],
    children: [
      {
        to: "tableau-de-bord",
        label: "Tableau de bord",
        title: "Tableau de bord comptabilité",
        icon: SvgComptabilite,
      },
      { to: "clients", label: "Clients", icon: SvgCrmGererClients },
      { to: "fournisseurs", label: "Fournisseurs", icon: SvgFournisseurs },
      { to: "etats", label: "États", icon: SvgSubmenuRh },
    ],
  },
  {
    id: "statistiques",
    label: "Statistiques",
    icon: SvgStatistiques,
    basePath: "/statistiques",
    children: null,
  },
  {
    id: "administrations",
    label: "Administrations",
    icon: SvgAdministrations,
    basePath: "/administrations",
    children: [
      {
        to: "clients-partenaires",
        label: "Clients & partenaires",
        icon: SvgCrmGererClients,
      },
      {
        to: "gestion-contrats",
        label: "Gestion des contrats",
        icon: SvgSubmenuRh,
      },
      {
        to: "agendas-rendez-vous",
        label: "Agendas et rendez-vous",
        icon: SvgCommun,
      },
      {
        to: "documents-internes",
        label: "Documents internes",
        icon: SvgSubmenuRh,
      },
    ],
  },
  {
    id: "rh",
    label: "Ressources Humaines",
    icon: SvgRh,
    basePath: "/rh",
    aliases: ["ressources-humaines"],
    children: [
      {
        to: "tableau-de-bord",
        label: "Tableau de bord RH",
        title: "Tableau de bord RH",
        icon: SvgSubmenuRh,
      },
      {
        to: "vue-groupe",
        label: "Vue groupe",
        icon: SvgSubmenuRh,
        requireGroupView: true,
      },
      { to: "employes", label: "Employés", icon: SvgSubmenuRh },
      { to: "departements", label: "Départements", icon: SvgSubmenuRh },
      { to: "paie", label: "Paie", icon: SvgSubmenuRh },
      { to: "presences", label: "Présences", icon: SvgSubmenuRh },
      { to: "conges", label: "Congés", icon: SvgSubmenuRh },
      { to: "recrutement", label: "Recrutement", icon: SvgSubmenuRh },
      { to: "documents-rh", label: "Documents RH", icon: SvgSubmenuRh },
      { to: "performances", label: "Performances", icon: SvgSubmenuRh },
      { to: "developpement", label: "Développement", icon: SvgSubmenuRh },
    ],
  },
  {
    id: "parametres",
    label: "Paramètres",
    icon: SvgParametres,
    basePath: "/parametres",
    children: [
      { to: "entreprise", label: "Entreprise", icon: SvgAdministrations },
      {
        to: "configurations-produits",
        label: "Configurations Produits",
        icon: SvgGestionProduit,
      },
      {
        to: "configurations-paiements",
        label: "Configurations Paiements",
        icon: SvgComptabilite,
      },
      {
        to: "configurations-fiscales",
        label: "Configurations Fiscales",
        icon: SvgParametres,
      },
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
    filterSidebarMenuItems(raw, enabledModules),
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
  const children = mod.children.filter(
    (child) => !child.requireGroupView || showGroup,
  );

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
