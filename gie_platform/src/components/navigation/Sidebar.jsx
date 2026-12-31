/**
 * Sidebar — rendu + ouverture du panneau.
 * Sous-menus en flyout latéral (desktop, tablette et téléphone).
 */
import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { createPortal } from "react-dom";
import { Home, X } from "lucide-react";
import SidebarItem from "./SidebarItem";
import BrandLogo from "./BrandLogo";
import "../../styles/sidebar.css";
import Submenu from "./Submenu";
import authService from "../../services/authService";
import { countCongesEnAttente, CONGES_CHANGED_EVENT } from "../../services/congesService";
import { syncPendingCongesNotifications } from "../../services/notificationsService";
import { getProjectActivityUnread } from "../../services/projectMessagesService";
import useProjectActivityBadge from "../features/projects/useProjectActivityBadge";
import {
  clearSubsidiaryContext,
  SUBSIDIARY_CONTEXT_EVENT,
} from "../../services/subsidiaryContext";
import { COMPANY_ADMIN_BASE, DASHBOARD_ADMIN, EMPLOYEE_BASE } from "../../constants/routes";
import { isEmployee } from "../../utils/authRedirect";
import { getModuleSegment } from "../../constants/sidebarModules";
import { HOLDING, MOTHER } from "../../constants/companyTypes";
import {
  getNavigationMenuItems,
  getSubmenuConfig,
  resolveNavModule,
} from "../../constants/navigationConfig";
import { useLanguage } from "../../i18n/LanguageContext";

const SUBMENU_GAP = 10;
const PANEL_EDGE = 12;
const FLYOUT_WIDTH = 264;
/** Offset vertical du bec par rapport au haut du panneau (aligné sur l’item). */
const CARET_ANCHOR = 22;
const BADGE_POLL_MS = 60_000;

function formatBadgeCount(n) {
  const count = Number(n) || 0;
  if (count <= 0) return null;
  return count > 99 ? "99+" : String(count);
}

export default function Sidebar({ mobileOpen = false, onMobileClose }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { tr } = useLanguage();
  const user = authService.getUser();

  const menuItems = getNavigationMenuItems(
    user,
    authService.getEnabledModules(),
  );

  const [openSubmenu, setOpenSubmenu] = useState(null);
  const [pendingConges, setPendingConges] = useState(0);
  const [panelPos, setPanelPos] = useState({
    top: 0,
    left: 0,
    backdropLeft: 304,
    caretTop: CARET_ANCHOR,
  });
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
    const panelWidth = panelEl?.offsetWidth || FLYOUT_WIDTH;

    // Ancre le panneau pour que le bec vise le centre de l’item choisi.
    const itemCenterY = itemRect.top + itemRect.height / 2;
    const preferredTop = itemCenterY - CARET_ANCHOR;
    const maxTop = Math.max(PANEL_EDGE, window.innerHeight - panelHeight - PANEL_EDGE);
    const top = Math.min(Math.max(PANEL_EDGE, preferredTop), maxTop);

    const preferredLeft = sidebarRect.right + SUBMENU_GAP;
    const maxLeft = Math.max(PANEL_EDGE, window.innerWidth - panelWidth - PANEL_EDGE);
    const left = Math.min(preferredLeft, maxLeft);

    const caretMin = 14;
    const caretMax = panelHeight > 0 ? Math.max(caretMin, panelHeight - 14) : CARET_ANCHOR;
    const caretTop = Math.min(caretMax, Math.max(caretMin, itemCenterY - top));

    setPanelPos({
      top,
      left,
      backdropLeft: Math.max(0, Math.round(sidebarRect.right)),
      caretTop,
    });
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

    setOpenSubmenu(null);
    onMobileClose?.();
    // Le siège revient à la vue groupe. Un compte nommé garde le pays et l'entreprise choisis.
    const estNomme =
      Boolean(user?.appointment?.groupView) &&
      user?.companyType !== HOLDING &&
      user?.companyType !== MOTHER;
    if (menuId === "dashboard" && !estNomme) clearSubsidiaryContext();
    navigate(
      menuId === "dashboard" ? DASHBOARD_ADMIN : `${COMPANY_ADMIN_BASE}/${menuId}`,
    );
  };

  const rhVisible = menuItems.some((item) => item.id === "rh");
  const congesBadge = formatBadgeCount(pendingConges);
  const projetsBadge = useProjectActivityBadge(
    getProjectActivityUnread,
    menuItems.some((item) => item.id === "gestion-projets"),
  );
  const moduleBadges = { rh: congesBadge, "gestion-projets": projetsBadge };

  const refreshCongesBadge = useCallback(async () => {
    if (!rhVisible) {
      setPendingConges(0);
      return;
    }
    try {
      const count = await countCongesEnAttente();
      setPendingConges(count);
      syncPendingCongesNotifications(count);
    } catch {
      setPendingConges(0);
    }
  }, [rhVisible]);

  useEffect(() => {
    refreshCongesBadge();
    const timer = window.setInterval(refreshCongesBadge, BADGE_POLL_MS);
    window.addEventListener(CONGES_CHANGED_EVENT, refreshCongesBadge);
    window.addEventListener(SUBSIDIARY_CONTEXT_EVENT, refreshCongesBadge);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(CONGES_CHANGED_EVENT, refreshCongesBadge);
      window.removeEventListener(SUBSIDIARY_CONTEXT_EVENT, refreshCongesBadge);
    };
  }, [refreshCongesBadge, location.pathname]);

  const submenuBadges = useMemo(
    () => (congesBadge ? { conges: congesBadge } : {}),
    [congesBadge],
  );

  const pathModule = getModuleSegment(location.pathname);
  const activeModuleId = resolveNavModule(pathModule)?.id || pathModule;
  const highlightModuleId = openSubmenu || activeModuleId;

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
    const firstLink = submenuRef.current?.querySelector(
      "a.submenu-link, [role='menuitem']",
    );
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
    openSubmenu && activeConfig
      ? createPortal(
          <>
            <div
              className="submenu-backdrop"
              style={{ left: panelPos.backdropLeft }}
              onMouseDown={(e) => {
                e.preventDefault();
                closeSubmenu();
              }}
              aria-hidden
            />
            <div
              ref={submenuRef}
              className="submenu-panel submenu-panel--floating"
              style={{
                top: panelPos.top,
                left: panelPos.left,
                "--submenu-caret-top": `${panelPos.caretTop}px`,
              }}
              tabIndex={-1}
              role="dialog"
              aria-label={`Sous-menu ${activeConfig.basePath}`}
            >
              <Submenu
                items={activeConfig.items}
                basePath={activeConfig.basePath}
                onNavigate={() => {
                  closeSubmenu();
                  onMobileClose?.();
                }}
                onRequestClose={closeSubmenu}
                badges={submenuBadges}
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
        className={`sidebar${mobileOpen ? " sidebar--mobile-open" : ""}`}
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
            {isEmployee(user) ? (
              <SidebarItem
                icon={Home}
                label={tr("Mon espace")}
                isActive={false}
                onClick={() => navigate(EMPLOYEE_BASE)}
              />
            ) : null}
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
                  label={tr(item.label)}
                  badge={moduleBadges[item.id] || null}
                  isActive={isModuleActive}
                  hasSubmenu={item.hasSubmenu}
                  isOpen={openSubmenu === item.id}
                  onClick={() => handleMenuClick(item.id, item.hasSubmenu)}
                />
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
