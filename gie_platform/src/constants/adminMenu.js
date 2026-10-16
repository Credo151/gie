import { ADMIN_BASE } from "./routes";
import {
  SvgCommun,
  SvgCrmGererClients,
  SvgCRM,
  SvgDashboard,
  SvgGestionFactures,
  SvgSubmenuRh,
} from "../components/icons/SidebarIcons";

/** Entrées du menu latéral super-admin. */
export const ADMIN_MENU_ITEMS = [
  {
    id: "dashboard",
    label: "Tableau de bord",
    icon: SvgDashboard,
    to: ADMIN_BASE,
    match: (path) => path === ADMIN_BASE || path === `${ADMIN_BASE}/`,
  },
  {
    id: "entreprises",
    label: "Entreprises",
    icon: SvgCommun,
    to: `${ADMIN_BASE}/entreprises`,
    match: (path) => path.startsWith(`${ADMIN_BASE}/entreprises`),
  },
  {
    id: "demandes",
    label: "Demandes",
    icon: SvgSubmenuRh,
    to: `${ADMIN_BASE}/demandes`,
    match: (path) => path.startsWith(`${ADMIN_BASE}/demandes`),
  },
  {
    id: "modules",
    label: "Modules",
    icon: SvgCRM,
    to: `${ADMIN_BASE}/modules`,
    match: (path) => path.startsWith(`${ADMIN_BASE}/modules`),
  },
  {
    id: "finances",
    label: "Finances",
    icon: SvgGestionFactures,
    to: `${ADMIN_BASE}/finances`,
    match: (path) => path.startsWith(`${ADMIN_BASE}/finances`),
  },
  {
    id: "utilisateurs-gie",
    label: "Utilisateurs et Rôles",
    icon: SvgCrmGererClients,
    to: `${ADMIN_BASE}/utilisateurs-gie`,
    match: (path) => path.startsWith(`${ADMIN_BASE}/utilisateurs-gie`),
  },
  {
    id: "journal",
    label: "Journal d'activité",
    icon: SvgGestionFactures,
    to: `${ADMIN_BASE}/journal`,
    match: (path) => path.startsWith(`${ADMIN_BASE}/journal`),
  },
  {
    id: "parametres",
    label: "Paramètres",
    icon: SvgCommun,
    to: `${ADMIN_BASE}/parametres`,
    match: (path) => path.startsWith(`${ADMIN_BASE}/parametres`),
  },
];

export function getAdminPageLabel(pathname) {
  if (pathname === ADMIN_BASE || pathname === `${ADMIN_BASE}/`) {
    return "Tableau de bord";
  }
  if (pathname.includes("/entreprises/nouvelle")) return "Nouvelle entreprise";
  if (/\/entreprises\/[^/]+$/.test(pathname)) return "Détail entreprise";
  if (pathname.startsWith(`${ADMIN_BASE}/entreprises`)) return "Entreprises";
  if (pathname.includes("/demandes/") && /\/demandes\/[^/]+$/.test(pathname)) {
    return "Examen du dossier";
  }
  if (pathname.startsWith(`${ADMIN_BASE}/demandes`)) return "Demandes";
  if (pathname.startsWith(`${ADMIN_BASE}/modules`)) return "Modules";
  if (pathname.startsWith(`${ADMIN_BASE}/finances`)) return "Finances";
  if (pathname.includes("/utilisateurs-gie/new")) return "Nouvel utilisateur";
  if (pathname.includes("/utilisateurs-gie/") && pathname.includes("/modifier")) {
    return "Modifier l'utilisateur";
  }
  if (/\/utilisateurs-gie\/[^/]+$/.test(pathname)) return "Détail utilisateur";
  if (pathname.startsWith(`${ADMIN_BASE}/utilisateurs-gie`)) {
    return "Utilisateurs et Rôles";
  }
  if (pathname.startsWith(`${ADMIN_BASE}/journal`)) return "Journal d'activité";
  if (pathname.startsWith(`${ADMIN_BASE}/parametres`)) return "Paramètres";
  return "Administration GIE";
}
