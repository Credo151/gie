/**
 * Sidebar — rendu + ouverture du panneau.
 * Desktop : flyout à droite. Tablette / téléphone : accordéon inline (tactile).
 */
import React, { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import SidebarItem from "./SidebarItem";
import BrandLogo from "./BrandLogo";
import "../../styles/sidebar.css";
import Submenu from "./Submenu";
import authService from "../../services/authService";
import { COMPANY_ADMIN_BASE, DASHBOARD_ADMIN } from "../../constants/routes";
import { getModuleSegment } from "../../constants/sidebarModules";
import {
  getNavigationMenuItems,
  getSubmenuConfig,
  resolveNavModule,
} from "../../constants/navigationConfig";
import useMediaQuery from "../../hooks/useMediaQuery";

const SUBMENU_GAP = 12;
const COMPACT_NAV_QUERY = "(max-width: 900px)";

export default function Sidebar({ mobileOpen = false, onMobileClose }) {
  const navigate = useNavigate();
  const location = useLocation();
  const user = authService.getUser();
  const isCompactNav = useMediaQuery(COMPACT_NAV_QUERY);

  const menuItems = getNavigationMenuItems(
    user,
    authService.getEnabledModules(),
  );

  const [openSubmenu, setOpenSubmenu] = useState(null);
  const [panelPos, setPanelPos] = useState({ top: 0, left: 0 });
  const sidebarRef = useRef(null);
  const submenuRef = useRef(null);
  const itemRefs = useRef({});
  const lastFocusedItemRef = useRef(null);

  const updatePanelPosition = useCallback((menuId) => {
    const itemNode = itemRefs.current[menuId]?.current;
    const sidebarNode = sidebarRef.current;
    if (!itemNode || !sidebarNode) return;

    const itemRect = itemNode.getBoundingClientRect();
    const sidebarRect = sidebarNode.getBoundingClientRect();
    const panelEl = submenuRef.current;
    const panelHeight = panelEl?.offsetHeight ?? 0;

    const preferredTop = itemRect.top + itemRect.height / 2 - panelHeight / 2;
    const left = sidebarRect.right + SUBMENU_GAP;
    const maxTop = Math.max(16, window.innerHeight - panelHeight - 16);
    const top = Math.min(Math.max(16, preferredTop), maxTop);

    setPanelPos({ top, left });
  }, []);

  const closeSubmenu = useCallback(() => {
    setOpenSubmenu(null);
    lastFocusedItemRef.current?.focus?.();
  }, []);

  const handleMenuClick = (menuId, hasSubmenu) => {
    if (hasSubmenu) {
      lastFocusedItemRef.current = itemRefs.current[menuId]?.current;
      setOpenSubmenu((prev) => {
        const next = prev === menuId ? null : menuId;
        if (next && !isCompactNav) {
          requestAnimationFrame(() => {
            updatePanelPosition(next);
            requestAnimationFrame(() => updatePanelPosition(next));
          });
        }
        return next;
      });
      return;
    }

    setOpenSubmenu(null);
    onMobileClose?.();
    navigate(
      menuId === "dashboard" ? DASHBOARD_ADMIN : `${COMPANY_ADMIN_BASE}/${menuId}`,
    );
  };

  // /admin/crm/clients → module « crm » ; /admin/dashboard → « dashboard ».
  const pathModule = getModuleSegment(location.pathname);
  const activeModuleId = resolveNavModule(pathModule)?.id || pathModule;

  const highlightModuleId = openSubmenu || activeModuleId;

  useEffect(() => {
    setOpenSubmenu(null);
  }, [location.pathname]);

  useEffect(() => {
    if (!openSubmenu || isCompactNav) return undefined;

    const onReposition = () => updatePanelPosition(openSubmenu);
    window.addEventListener("resize", onReposition);
    const scrollEl = sidebarRef.current?.querySelector(".sidebar-scroll-area");
    scrollEl?.addEventListener("scroll", onReposition, { passive: true });

    return () => {
      window.removeEventListener("resize", onReposition);
      scrollEl?.removeEventListener("scroll", onReposition);
    };
  }, [openSubmenu, updatePanelPosition, isCompactNav]);

  useEffect(() => {
    if (!openSubmenu || isCompactNav) return;
    const firstLink = submenuRef.current?.querySelector(
      "a.submenu-link, [role='menuitem']",
    );
    firstLink?.focus?.();
  }, [openSubmenu, isCompactNav]);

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

    function onKey(e) {
      if (e.key !== "Escape") return;
      if (openSubmenu) {
        e.preventDefault();
        closeSubmenu();
        return;
      }
      if (mobileOpen) onMobileClose?.();
    }

    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [openSubmenu, closeSubmenu, mobileOpen, onMobileClose]);

  const activeConfig = openSubmenu
    ? getSubmenuConfig(openSubmenu, { user })
    : null;

  const submenuPortal =
    !isCompactNav && openSubmenu && activeConfig
      ? createPortal(
          <>
            <div
              className="submenu-backdrop"
              onMouseDown={(e) => {
                e.preventDefault();
                closeSubmenu();
              }}
              aria-hidden
            />
            <div
              ref={submenuRef}
              className="submenu-panel submenu-panel--floating"
              style={{ top: panelPos.top, left: panelPos.left }}
              tabIndex={-1}
              role="dialog"
              aria-label={`Sous-menu ${activeConfig.basePath}`}
            >
              <Submenu
                items={activeConfig.items}
                basePath={activeConfig.basePath}
                variant="flyout"
                onNavigate={() => {
                  closeSubmenu();
                  onMobileClose?.();
                }}
                onRequestClose={closeSubmenu}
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
        className={`sidebar${mobileOpen ? " sidebar--mobile-open" : ""}${
          isCompactNav ? " sidebar--compact-nav" : ""
        }`}
        role="navigation"
        aria-label="Sidebar"
        id="app-sidebar"
      >
        <div className="sidebar-scroll-area">
          <div className="sidebar-header">
            <BrandLogo preferCompanyLogo />
            <button
              type="button"
              className="sidebar-mobile-close"
              onClick={onMobileClose}
              aria-label="Fermer le menu"
            >
              <X size={20} aria-hidden />
            </button>
          </div>

          <hr className="sidebar-separator" />

          <nav className="sidebar-nav">
            {menuItems.map((item) => {
              if (!itemRefs.current[item.id]) {
                itemRefs.current[item.id] = React.createRef();
              }
              const isModuleActive = highlightModuleId === item.id;
              const isOpen = openSubmenu === item.id;
              const inlineConfig =
                isCompactNav && isOpen
                  ? getSubmenuConfig(item.id, { user })
                  : null;

              return (
                <div key={item.id} className="sidebar-nav-group">
                  <SidebarItem
                    itemRef={itemRefs.current[item.id]}
                    icon={item.icon}
                    label={item.label}
                    isActive={isModuleActive}
                    hasSubmenu={item.hasSubmenu}
                    isOpen={isOpen}
                    onClick={() => handleMenuClick(item.id, item.hasSubmenu)}
                  />
                  {inlineConfig ? (
                    <div
                      className="submenu-panel submenu-panel--inline"
                      role="region"
                      aria-label={`Sous-menu ${item.label}`}
                    >
                      <Submenu
                        items={inlineConfig.items}
                        basePath={inlineConfig.basePath}
                        variant="inline"
                        onNavigate={() => {
                          closeSubmenu();
                          onMobileClose?.();
                        }}
                        onRequestClose={closeSubmenu}
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </nav>
        </div>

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
