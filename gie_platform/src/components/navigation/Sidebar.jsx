/**
 * Sidebar — rendu + ouverture du panneau.
 * La structure du menu vient de navigationConfig (source unique).
 */
import React, { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { createPortal } from "react-dom";
import SidebarItem from "./SidebarItem";
import BrandLogo from "./BrandLogo";
import "../../styles/sidebar.css";
import Submenu from "./Submenu";
import authService from "../../services/authService";
import {
  getNavigationMenuItems,
  getSubmenuConfig,
  resolveNavModule,
} from "../../constants/navigationConfig";

const SUBMENU_GAP = 12;

export default function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = authService.getUser();

  const menuItems = getNavigationMenuItems(
    user,
    authService.getEnabledModules(),
  );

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
      // Ne pas refermer au 2e clic sur le même module (sinon le surlignage
      // retombe sur l’ancienne route, ex. Factures alors qu’on veut CRM).
      setOpenSubmenu((prev) => {
        if (prev === menuId) return prev;
        requestAnimationFrame(() => {
          updatePanelPosition(menuId);
          requestAnimationFrame(() => updatePanelPosition(menuId));
        });
        return menuId;
      });
      return;
    }

    setOpenSubmenu(null);
    navigate(menuId === "dashboard" ? "/dashboard" : `/${menuId}`);
  };

  const pathModule =
    location.pathname.split("/").filter(Boolean)[0] || "dashboard";
  const activeModuleId = resolveNavModule(pathModule)?.id || pathModule;

  const closeSubmenu = useCallback(() => setOpenSubmenu(null), []);

  /** Un seul module “actif” : panneau ouvert, sinon module de la route. */
  const highlightModuleId = openSubmenu || activeModuleId;

  /* Ferme le panneau après navigation — pas avant (évite le flash vers l’ancien actif). */
  useEffect(() => {
    setOpenSubmenu(null);
  }, [location.pathname]);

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
      if (e.target.closest?.(".submenu-backdrop")) return;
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

  const activeConfig = openSubmenu
    ? getSubmenuConfig(openSubmenu, { user })
    : null;

  const submenuPortal =
    openSubmenu && activeConfig
      ? createPortal(
          <>
            <div
              className="submenu-backdrop"
              onMouseDown={(e) => {
                e.preventDefault();
                setOpenSubmenu(null);
              }}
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
              if (!itemRefs.current[item.id]) {
                itemRefs.current[item.id] = React.createRef();
              }
              const isModuleActive = highlightModuleId === item.id;
              return (
                <SidebarItem
                  key={item.id}
                  itemRef={itemRefs.current[item.id]}
                  icon={item.icon}
                  label={item.label}
                  isActive={isModuleActive}
                  hasSubmenu={item.hasSubmenu}
                  isOpen={openSubmenu === item.id}
                  onClick={() => handleMenuClick(item.id, item.hasSubmenu)}
                />
              );
            })}
          </nav>
        </div>

        {/* Décor vagues bas de menu — maquette bleu royal */}
        <div className="sidebar-waves" aria-hidden="true">
          <svg
            className="sidebar-waves__svg"
            viewBox="0 0 288 180"
            xmlns="http://www.w3.org/2000/svg"
            preserveAspectRatio="none"
          >
            <path
              className="sidebar-waves__layer sidebar-waves__layer--back"
              d="M-8 96C36 58 72 128 118 86C164 44 208 18 296 46V180H-8V96Z"
            />
            <path
              className="sidebar-waves__layer sidebar-waves__layer--mid"
              d="M-8 118C40 88 78 148 132 112C186 76 232 64 296 90V180H-8V118Z"
            />
            <path
              className="sidebar-waves__layer sidebar-waves__layer--front"
              d="M-8 144C46 128 92 162 148 146C204 130 248 122 296 138V180H-8V144Z"
            />
          </svg>
        </div>
      </aside>
      {submenuPortal}
    </>
  );
}
