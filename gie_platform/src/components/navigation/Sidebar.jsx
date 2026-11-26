// Sidebar - Menu latéral du Dashboard
import React, { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { createPortal } from "react-dom";
import SidebarItem from "./SidebarItem";
import BrandLogo from "./BrandLogo";
import "../../styles/sidebar.css";
import Submenu from "./Submenu";
import authService from "../../services/authService";
import { canShowGroupView } from "../../constants/companyTypes";
import {
  filterSidebarMenuItems,
  filterDemoReadyMenuItems,
  filterDemoReadySubmenuItems,
} from "../../constants/sidebarModules";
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
} from "../icons/SidebarIcons";

const MODULES_WITH_SUBMENU = [
  "gestion-produits",
  "gestion-factures",
  "crm",
  "comptabilite",
  "rh",
  "ressources-humaines",
  "parametres",
  "administrations",
];

const SUBMENU_GAP = 12;

export default function Sidebar({ currentPage = "dashboard" }) {
  const navigate = useNavigate();
  const current = String(currentPage || "dashboard").toLowerCase();
  const location = useLocation();

  const menuItems = filterDemoReadyMenuItems(
    filterSidebarMenuItems(
      [
        {
          id: "dashboard",
          label: "Dashboard",
          icon: SvgDashboard,
          hasSubmenu: false,
        },
        {
          id: "gestion-factures",
          label: "Gestions factures",
          icon: SvgGestionFactures,
          hasSubmenu: true,
        },
        {
          id: "gestion-produits",
          label: "Gestion produits",
          icon: SvgGestionProduit,
          hasSubmenu: true,
        },
        { id: "crm", label: "CRM", icon: SvgCRM, hasSubmenu: true },
        {
          id: "gestion-projets",
          label: "Gestion projets",
          icon: SvgCommun,
          hasSubmenu: false,
        },
        {
          id: "comptabilite",
          label: "Comptabilité",
          icon: SvgCommun,
          hasSubmenu: true,
        },
        {
          id: "statistiques",
          label: "Statistiques",
          icon: SvgCommun,
          hasSubmenu: false,
        },
        {
          id: "administrations",
          label: "Administrations",
          icon: SvgCommun,
          hasSubmenu: true,
        },
        {
          id: "rh",
          label: "Ressources Humaines",
          icon: SvgCommun,
          hasSubmenu: true,
        },
        {
          id: "parametres",
          label: "Paramètres",
          icon: SvgCommun,
          hasSubmenu: true,
        },
      ],
      authService.getEnabledModules(),
    ),
  );

  const gestionProduitsItems = filterDemoReadySubmenuItems([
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
  ]);

  const gestionFacturesItems = filterDemoReadySubmenuItems([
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
  ]);

  const crmItems = filterDemoReadySubmenuItems([
    {
      to: "nouveau-client",
      label: "Nouveau client",
      icon: SvgCrmNouveauClient,
    },
    { to: "clients", label: "Gérer les clients", icon: SvgCrmGererClients },
    { to: "groupes", label: "Groupes de clients", icon: SvgCrmGroupesClients },
    { to: "tickets", label: "Tickets d'assistance", icon: SvgCrmTickets },
  ]);

  const ressourcesHumainesItems = filterDemoReadySubmenuItems([
    { to: "tableau-de-bord", label: "Tableau de bord RH", icon: SvgSubmenuRh },
    ...(canShowGroupView(authService.getUser())
      ? [{ to: "vue-groupe", label: "Vue groupe", icon: SvgSubmenuRh }]
      : []),
    { to: "employes", label: "Employés", icon: SvgSubmenuRh },
    { to: "departements", label: "Départements", icon: SvgSubmenuRh },
    { to: "paie", label: "Paie", icon: SvgSubmenuRh },
    { to: "presences", label: "Présences", icon: SvgSubmenuRh },
    { to: "conges", label: "Congés", icon: SvgSubmenuRh },
    { to: "recrutement", label: "Recrutement", icon: SvgSubmenuRh },
    { to: "documents-rh", label: "Documents RH", icon: SvgSubmenuRh },
    { to: "performances", label: "Performances", icon: SvgSubmenuRh },
    { to: "developpement", label: "Développement", icon: SvgSubmenuRh },
  ]);

  const comptabiliteItems = filterDemoReadySubmenuItems([
    {
      to: "tableau-de-bord",
      label: "Tableau de bord",
      icon: SvgSubmenuRh,
    },
    { to: "clients", label: "Clients", icon: SvgCrmGererClients },
    { to: "fournisseurs", label: "Fournisseurs", icon: SvgFournisseurs },
    { to: "etats", label: "États", icon: SvgSubmenuRh },
  ]);

  const administrationsItems = filterDemoReadySubmenuItems([
    { to: "clients-partenaires", label: "Clients & partenaires", icon: SvgCommun },
    { to: "gestion-contrats", label: "Gestion des contrats", icon: SvgCommun },
    { to: "agendas-rendez-vous", label: "Agendas et rendez-vous", icon: SvgCommun },
    { to: "documents-internes", label: "Documents internes", icon: SvgCommun },
  ]);

  const parametresItems = filterDemoReadySubmenuItems([
    { to: "entreprise", label: "Entreprise", icon: SvgCommun },
    {
      to: "configurations-produits",
      label: "Configurations Produits",
      icon: SvgCommun,
    },
    {
      to: "configurations-paiements",
      label: "Configurations Paiements",
      icon: SvgCommun,
    },
    {
      to: "configurations-fiscales",
      label: "Configurations Fiscales",
      icon: SvgCommun,
    },
  ]);

  const submenuConfig = {
    "gestion-produits": {
      items: gestionProduitsItems,
      basePath: "/gestion-produits",
    },
    "gestion-factures": {
      items: gestionFacturesItems,
      basePath: "/gestion-factures",
    },
    crm: { items: crmItems, basePath: "/crm" },
    comptabilite: {
      items: comptabiliteItems,
      basePath: "/comptabilite",
    },
    rh: {
      items: ressourcesHumainesItems,
      basePath: "/rh",
    },
    "ressources-humaines": {
      items: ressourcesHumainesItems,
      basePath: "/rh",
    },
    administrations: {
      items: administrationsItems,
      basePath: "/administrations",
    },
    parametres: {
      items: parametresItems,
      basePath: "/parametres",
    },
  };

  const [openSubmenu, setOpenSubmenu] = useState(null);
  const [panelPos, setPanelPos] = useState({ top: 0, left: 0 });
  const sidebarRef = useRef(null);
  const submenuRef = useRef(null);
  const itemRefs = useRef({});

  const updatePanelPosition = useCallback((menuId) => {
    const itemNode = itemRefs.current[menuId]?.current;
    const sidebarNode = sidebarRef.current;
    if (!itemNode || !sidebarNode) return;

    const itemRect = itemNode.getBoundingClientRect();
    const sidebarRect = sidebarNode.getBoundingClientRect();
    const panelEl = submenuRef.current;
    const panelHeight = panelEl?.offsetHeight ?? 0;

    // Centre le panneau sur l’entrée cliquée (évite qu’il tombe trop bas
    // pour les modules en bas du sidebar, ex. Comptabilité).
    const preferredTop = itemRect.top + itemRect.height / 2 - panelHeight / 2;
    const left = sidebarRect.right + SUBMENU_GAP;
    const maxTop = Math.max(16, window.innerHeight - panelHeight - 16);
    const top = Math.min(Math.max(16, preferredTop), maxTop);

    setPanelPos({ top, left });
  }, []);

  const handleMenuClick = (menuId, hasSubmenu) => {
    if (hasSubmenu) {
      setOpenSubmenu((prev) => {
        const next = prev === menuId ? null : menuId;
        if (next) {
          requestAnimationFrame(() => {
            updatePanelPosition(next);
            requestAnimationFrame(() => updatePanelPosition(next));
          });
        }
        return next;
      });
      return;
    }

    navigate(menuId === "dashboard" ? "/dashboard" : `/${menuId}`);
    setOpenSubmenu(null);
  };

  const pathModule =
    location.pathname.split("/").filter(Boolean)[0] || "dashboard";

  const closeSubmenu = useCallback(() => setOpenSubmenu(null), []);

  /* Ferme le sous-menu si on quitte un module qui en possède un (sans le rouvrir au refresh). */
  useEffect(() => {
    if (!MODULES_WITH_SUBMENU.includes(pathModule)) {
      setOpenSubmenu(null);
    }
  }, [pathModule]);

  /* Ferme le panneau dès qu'une page est affichée (clic sous-menu, cartes, etc.). */
  useEffect(() => {
    closeSubmenu();
  }, [location.pathname, closeSubmenu]);

  useEffect(() => {
    if (!openSubmenu) return undefined;

    const onReposition = () => updatePanelPosition(openSubmenu);
    window.addEventListener("resize", onReposition);
    const scrollEl = sidebarRef.current?.querySelector(".sidebar-scroll-area");
    scrollEl?.addEventListener("scroll", onReposition, { passive: true });

    return () => {
      window.removeEventListener("resize", onReposition);
      scrollEl?.removeEventListener("scroll", onReposition);
    };
  }, [openSubmenu, updatePanelPosition]);

  useEffect(() => {
    if (!openSubmenu) return;
    const firstLink = submenuRef.current?.querySelector("a.submenu-link");
    firstLink?.focus?.();
  }, [openSubmenu]);

  useEffect(() => {
    function onDocClick(e) {
      const sidebarNode = sidebarRef.current;
      const panel = submenuRef.current;
      const nestedPanel = document.querySelector(
        ".nested-submenu-panel--floating",
      );
      if (sidebarNode?.contains(e.target)) return;
      if (panel?.contains(e.target)) return;
      if (nestedPanel?.contains(e.target)) return;
      setOpenSubmenu(null);
    }

    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const activeConfig = openSubmenu ? submenuConfig[openSubmenu] : null;

  const submenuPortal =
    openSubmenu && activeConfig
      ? createPortal(
          <>
            <div
              className="submenu-backdrop"
              onClick={() => setOpenSubmenu(null)}
              aria-hidden
            />
            <div
              ref={submenuRef}
              className="submenu-panel submenu-panel--floating"
              style={{ top: panelPos.top, left: panelPos.left }}
              tabIndex={-1}
            >
              <Submenu
                items={activeConfig.items}
                basePath={activeConfig.basePath}
                onNavigate={closeSubmenu}
              />
            </div>
          </>,
          document.body,
        )
      : null;

  return (
    <>
      <aside
        ref={sidebarRef}
        className="sidebar"
        role="navigation"
        aria-label="Sidebar"
      >
        <div className="sidebar-scroll-area">
          <div className="sidebar-header">
            <BrandLogo />
          </div>

          <hr className="sidebar-separator" />

          <nav className="sidebar-nav">
            {menuItems.map((item) => {
              if (!itemRefs.current[item.id])
                itemRefs.current[item.id] = React.createRef();
              const isModuleActive = pathModule === item.id;
              return (
                <SidebarItem
                  key={item.id}
                  itemRef={itemRefs.current[item.id]}
                  icon={item.icon}
                  label={item.label}
                  isActive={isModuleActive || item.id === current}
                  hasSubmenu={item.hasSubmenu}
                  isOpen={openSubmenu === item.id}
                  onClick={() => handleMenuClick(item.id, item.hasSubmenu)}
                />
              );
            })}
          </nav>

          <div className="sidebar-footer">
            <small>© {new Date().getFullYear()} GIE Platform</small>
          </div>
        </div>
      </aside>
      {submenuPortal}
    </>
  );
}
