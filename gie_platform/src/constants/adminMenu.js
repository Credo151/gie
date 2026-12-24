import {
  LayoutDashboard,
  Building2,
  ClipboardList,
  Boxes,
  Wallet,
  Users,
  ScrollText,
  Settings,
  BarChart3,
  FileText,
  Receipt,
  TrendingUp,
  BadgeDollarSign,
  Globe2,
  UserPlus,
  Shield,
  Gauge,
  CreditCard,
} from "lucide-react";
import { ADMIN_BASE, DASHBOARD_SUPER_ADMIN } from "./routes";

/** Sous-menu flottant « Paramètres » : `to` = segment de `/parametres/:section`. */
export const PARAMETRES_SUBMENU = [
  { to: ".", label: "Vue d'ensemble", icon: LayoutDashboard },
  { to: "general", label: "Général", icon: Globe2 },
  { to: "inscriptions", label: "Inscriptions", icon: UserPlus },
  { to: "securite", label: "Sécurité", icon: Shield },
  { to: "quotas", label: "Quotas", icon: Gauge },
  { to: "modules", label: "Modules par défaut", icon: Boxes },
  { to: "paiement", label: "Passerelle KPPAY", icon: CreditCard },
];

/** Entrées du menu latéral super-admin (icônes Lucide ligne). */
export const ADMIN_MENU_ITEMS = [
  {
    id: "dashboard",
    label: "Tableau de bord",
    icon: LayoutDashboard,
    to: DASHBOARD_SUPER_ADMIN,
    match: (path) =>
      path === DASHBOARD_SUPER_ADMIN ||
      path === `${DASHBOARD_SUPER_ADMIN}/` ||
      path === ADMIN_BASE ||
      path === `${ADMIN_BASE}/`,
  },
  {
    id: "entreprises",
    label: "Entreprises",
    icon: Building2,
    to: `${ADMIN_BASE}/entreprises`,
    match: (path) => path.startsWith(`${ADMIN_BASE}/entreprises`),
  },
  {
    id: "demandes",
    label: "Demandes",
    icon: ClipboardList,
    to: `${ADMIN_BASE}/demandes`,
    match: (path) => path.startsWith(`${ADMIN_BASE}/demandes`),
  },
  {
    id: "modules",
    label: "Modules",
    icon: Boxes,
    to: `${ADMIN_BASE}/modules`,
    match: (path) => path.startsWith(`${ADMIN_BASE}/modules`),
  },
  {
    id: "finances",
    label: "Finances",
    icon: Wallet,
    to: `${ADMIN_BASE}/finances`,
    match: (path) => path.startsWith(`${ADMIN_BASE}/finances`),
    children: [
      { to: ".", label: "Vue d'ensemble", icon: BarChart3 },
      { to: "contrats", label: "Contrats", icon: FileText },
      { to: "factures", label: "Factures", icon: Receipt },
      { to: "revenus", label: "Revenus & évolution", icon: TrendingUp },
    ],
  },
  {
    id: "offres",
    label: "Offres & tarifs",
    icon: BadgeDollarSign,
    to: `${ADMIN_BASE}/offres`,
    match: (path) => path.startsWith(`${ADMIN_BASE}/offres`),
  },
  {
    id: "utilisateurs-gie",
    label: "Utilisateurs et Rôles",
    icon: Users,
    to: `${ADMIN_BASE}/utilisateurs-gie`,
    match: (path) => path.startsWith(`${ADMIN_BASE}/utilisateurs-gie`),
  },
  {
    id: "journal",
    label: "Journal d'activité",
    icon: ScrollText,
    to: `${ADMIN_BASE}/journal`,
    match: (path) => path.startsWith(`${ADMIN_BASE}/journal`),
  },
  {
    id: "parametres",
    label: "Paramètres",
    icon: Settings,
    to: `${ADMIN_BASE}/parametres`,
    match: (path) => path.startsWith(`${ADMIN_BASE}/parametres`),
    children: PARAMETRES_SUBMENU,
  },
];

export function getAdminPageLabel(pathname) {
  if (
    pathname === ADMIN_BASE ||
    pathname === `${ADMIN_BASE}/` ||
    pathname === DASHBOARD_SUPER_ADMIN ||
    pathname === `${DASHBOARD_SUPER_ADMIN}/`
  ) {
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
  if (pathname === `${ADMIN_BASE}/finances` || pathname === `${ADMIN_BASE}/finances/`) {
    return "Vue d'ensemble";
  }
  if (pathname.startsWith(`${ADMIN_BASE}/finances/contrats`)) return "Contrats";
  if (pathname.startsWith(`${ADMIN_BASE}/finances/factures`)) return "Factures";
  if (pathname.startsWith(`${ADMIN_BASE}/finances/revenus`)) return "Revenus & évolution";
  if (pathname.startsWith(`${ADMIN_BASE}/finances`)) return "Finances";
  if (pathname.startsWith(`${ADMIN_BASE}/offres`)) return "Offres & tarifs";
  if (pathname.includes("/utilisateurs-gie/new")) return "Nouvel utilisateur";
  if (pathname.includes("/utilisateurs-gie/") && pathname.includes("/modifier")) {
    return "Modifier l'utilisateur";
  }
  if (/\/utilisateurs-gie\/[^/]+$/.test(pathname)) return "Détail utilisateur";
  if (pathname.startsWith(`${ADMIN_BASE}/utilisateurs-gie`)) {
    return "Utilisateurs et Rôles";
  }
  if (pathname.startsWith(`${ADMIN_BASE}/journal`)) return "Journal d'activité";
  if (pathname.startsWith(`${ADMIN_BASE}/parametres/`)) {
    const segment = pathname.slice(`${ADMIN_BASE}/parametres/`.length).split("/")[0];
    const entry = PARAMETRES_SUBMENU.find((it) => it.to === segment);
    if (entry) return entry.label;
  }
  if (pathname.startsWith(`${ADMIN_BASE}/parametres`)) return "Paramètres";
  return "Administration GIE";
}
