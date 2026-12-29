import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { ADMIN_MENU_ITEMS } from "../../constants/adminMenu";
import {
  GIE_ROLE_LABELS,
  PLATFORM_FULL_ACCESS_ROLES,
  canAccessAdminModule,
} from "../../constants/platformRoles";
import authService from "../../services/authService";
import { getPendingApplicationsCount } from "../../services/applicationsService";
import { getPlatformStats } from "../../services/companiesService";
import {
  syncPlatformApplicationNotifications,
  syncPlatformQuitusModuleNotifications,
} from "../../services/notificationsService";
import BrandLogo from "./BrandLogo";
import SidebarItem from "./SidebarItem";
import Submenu from "./Submenu";
import { useLanguage } from "../../i18n/LanguageContext";

const SUBMENU_GAP = 10;
const PANEL_EDGE = 12;
const FLYOUT_WIDTH = 264;
const CARET_ANCHOR = 22;
const BADGE_POLL_MS = 60_000;

function formatBadgeCount(n) {
  const count = Number(n) || 0;
  if (count <= 0) return null;
  return count > 99 ? "99+" : String(count);
}

export default function AdminSidebar({ onMobileClose }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { tr } = useLanguage();
  const path = location.pathname;
  const user = authService.getUser();
  const roleLabel = tr(GIE_ROLE_LABELS[user?.role] || "Staff GIE");

  const [openSubmenu, setOpenSubmenu] = useState(null);
  const [panelPos, setPanelPos] = useState({
    top: 0,
    left: 0,
    backdropLeft: 304,
    caretTop: CARET_ANCHOR,
  });
  const [pendingDemandes, setPendingDemandes] = useState(0);
  const sidebarRef = useRef(null);
  const submenuRef = useRef(null);
  const itemRefs = useRef({});
  const lastFocusedItemRef = useRef(null);

  const menuItems = useMemo(() => {
    if (!user || PLATFORM_FULL_ACCESS_ROLES.includes(user.role)) {
      return ADMIN_MENU_ITEMS;
    }
    return ADMIN_MENU_ITEMS.filter((item) => canAccessAdminModule(user, item.id));
  }, [user]);

  const menuBadges = useMemo(
    () => ({
      demandes: formatBadgeCount(pendingDemandes),
    }),
    [pendingDemandes],
  );

  const refreshBadges = useCallback(async () => {
    try {
      let stats = null;
      try {
        stats = await getPlatformStats();
      } catch {
        stats = null;
      }
      const enAttente = stats
        ? Number(stats.pendingApplications) || 0
        : await getPendingApplicationsCount();
      // Le badge « Demandes » compte aussi les demandes de modules à traiter.
      setPendingDemandes(enAttente + (Number(stats?.pendingModuleRequests) || 0));
      syncPlatformApplicationNotifications(enAttente);
      syncPlatformQuitusModuleNotifications(stats?.quitusModuleMerges);
    } catch {
      // Badge best-effort : ne bloque pas la navigation.
    }
  }, []);

  useEffect(() => {
    refreshBadges();
    const timer = window.setInterval(refreshBadges, BADGE_POLL_MS);
    return () => window.clearInterval(timer);
  }, [refreshBadges, location.pathname]);

  const updatePanelPosition = useCallback((menuId) => {
    const itemNode = itemRefs.current[menuId]?.current;
    const sidebarNode = sidebarRef.current;
    if (!itemNode || !sidebarNode) return;

    const itemRect = itemNode.getBoundingClientRect();
    const sidebarRect = sidebarNode.getBoundingClientRect();
    const panelHeight = submenuRef.current?.offsetHeight ?? 0;
    const panelWidth = submenuRef.current?.offsetWidth || FLYOUT_WIDTH;
    const itemCenterY = itemRect.top + itemRect.height / 2;
    const preferredTop = itemCenterY - CARET_ANCHOR;
    const maxTop = Math.max(PANEL_EDGE, window.innerHeight - panelHeight - PANEL_EDGE);
    const top = Math.min(Math.max(PANEL_EDGE, preferredTop), maxTop);
    const preferredLeft = sidebarRect.right + SUBMENU_GAP;
    const maxLeft = Math.max(PANEL_EDGE, window.innerWidth - panelWidth - PANEL_EDGE);
    const caretMin = 14;
    const caretMax = panelHeight > 0 ? Math.max(caretMin, panelHeight - 14) : CARET_ANCHOR;
    const caretTop = Math.min(caretMax, Math.max(caretMin, itemCenterY - top));

    setPanelPos({
      top,
      left: Math.min(preferredLeft, maxLeft),
      backdropLeft: Math.max(0, Math.round(sidebarRect.right)),
      caretTop,
    });
  }, []);

  const closeSubmenu = useCallback(() => {
    setOpenSubmenu(null);
    lastFocusedItemRef.current?.focus?.();
  }, []);

  const handleMenuClick = (item) => {
    if (item.children?.length) {
      lastFocusedItemRef.current = itemRefs.current[item.id]?.current;
      setOpenSubmenu((prev) => {
        const next = prev === item.id ? null : item.id;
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
    navigate(item.to);
  };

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
    function onDocClick(event) {
      if (event.target.closest?.(".submenu-backdrop")) return;
      if (sidebarRef.current?.contains(event.target)) return;
      if (submenuRef.current?.contains(event.target)) return;
      setOpenSubmenu(null);
    }
    function onKey(event) {
      if (event.key === "Escape" && openSubmenu) {
        event.preventDefault();
        closeSubmenu();
      }
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [openSubmenu, closeSubmenu]);

  const itemOuvert = menuItems.find((item) => item.id === openSubmenu);

  const submenuPortal =
    itemOuvert?.children?.length
      ? createPortal(
          <>
            <div
              className="submenu-backdrop"
              style={{ left: panelPos.backdropLeft }}
              onMouseDown={(event) => {
                event.preventDefault();
                closeSubmenu();
              }}
              aria-hidden
            />
            <div
              ref={submenuRef}
              className="submenu-panel submenu-panel--floating admin-menu-pop"
              style={{
                top: panelPos.top,
                left: panelPos.left,
                "--submenu-caret-top": `${panelPos.caretTop}px`,
              }}
              tabIndex={-1}
              role="dialog"
              aria-label={`Sous-menu ${itemOuvert.label}`}
            >
              <Submenu
                items={itemOuvert.children}
                basePath={itemOuvert.to}
                onNavigate={closeSubmenu}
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
        className="sidebar"
        role="navigation"
        aria-label="Navigation super-admin"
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
              const hasSubmenu = Boolean(item.children?.length);
              const menuOuvert = Boolean(openSubmenu);
              return (
                <SidebarItem
                  key={item.id}
                  itemRef={itemRefs.current[item.id]}
                  icon={item.icon}
                  label={tr(item.label)}
                  badge={menuBadges[item.id] || null}
                  isActive={menuOuvert ? openSubmenu === item.id : item.match(path)}
                  hasSubmenu={hasSubmenu}
                  isOpen={openSubmenu === item.id}
                  onClick={() => handleMenuClick(item)}
                />
              );
            })}
          </nav>

          <div className="admin-sidebar-badge">
            <span>{roleLabel}</span>
          </div>

          <div className="sidebar-footer">
            <small>© {new Date().getFullYear()} GIE Platform</small>
          </div>
        </div>
      </aside>
      {submenuPortal}
    </>
  );
}
