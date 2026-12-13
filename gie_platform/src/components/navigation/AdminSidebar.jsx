import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { ADMIN_MENU_ITEMS } from "../../constants/adminMenu";
import {
  GIE_ROLE_LABELS,
  PLATFORM_FULL_ACCESS_ROLES,
  canAccessAdminModule,
} from "../../constants/platformRoles";
import authService from "../../services/authService";
import { getPendingApplicationsCount } from "../../services/applicationsService";
import {
  syncPlatformApplicationNotifications,
} from "../../services/notificationsService";
import useMediaQuery from "../../hooks/useMediaQuery";
import BrandLogo from "./BrandLogo";
import SidebarItem from "./SidebarItem";
import Submenu from "./Submenu";

const SUBMENU_GAP = 12;
const BADGE_POLL_MS = 60_000;
const COMPACT_NAV_QUERY = "(max-width: 900px)";

function formatBadgeCount(n) {
  const count = Number(n) || 0;
  if (count <= 0) return null;
  return count > 99 ? "99+" : String(count);
}

export default function AdminSidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const path = location.pathname;
  const user = authService.getUser();
  const roleLabel = GIE_ROLE_LABELS[user?.role] || "Staff GIE";
  const isCompactNav = useMediaQuery(COMPACT_NAV_QUERY);

  const [openSubmenu, setOpenSubmenu] = useState(null);
  const [panelPos, setPanelPos] = useState({ top: 0, left: 0 });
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
      const count = await getPendingApplicationsCount();
      setPendingDemandes(count);
      syncPlatformApplicationNotifications(count);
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
    const preferredTop = itemRect.top + itemRect.height / 2 - panelHeight / 2;
    const left = sidebarRect.right + SUBMENU_GAP;
    const maxTop = Math.max(16, window.innerHeight - panelHeight - 16);

    setPanelPos({
      top: Math.min(Math.max(16, preferredTop), maxTop),
      left,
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
    navigate(item.to);
  };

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
    !isCompactNav && itemOuvert?.children?.length
      ? createPortal(
          <>
            <div
              className="submenu-backdrop"
              onMouseDown={(event) => {
                event.preventDefault();
                closeSubmenu();
              }}
              aria-hidden
            />
            <div
              ref={submenuRef}
              className="submenu-panel submenu-panel--floating admin-menu-pop"
              style={{ top: panelPos.top, left: panelPos.left }}
              tabIndex={-1}
              role="dialog"
              aria-label={`Sous-menu ${itemOuvert.label}`}
            >
              <Submenu
                items={itemOuvert.children}
                basePath={itemOuvert.to}
                variant="flyout"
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
        className={`sidebar${isCompactNav ? " sidebar--compact-nav" : ""}`}
        role="navigation"
        aria-label="Navigation super-admin"
      >
        <div className="sidebar-scroll-area">
          <div className="sidebar-header">
            <BrandLogo preferCompanyLogo />
          </div>

          <hr className="sidebar-separator" />

          <nav className="sidebar-nav">
            {menuItems.map((item) => {
              if (!itemRefs.current[item.id]) {
                itemRefs.current[item.id] = React.createRef();
              }
              const hasSubmenu = Boolean(item.children?.length);
              const menuOuvert = Boolean(openSubmenu);
              const isOpen = openSubmenu === item.id;
              return (
                <div key={item.id} className="sidebar-nav-group">
                  <SidebarItem
                    itemRef={itemRefs.current[item.id]}
                    icon={item.icon}
                    label={item.label}
                    badge={menuBadges[item.id] || null}
                    isActive={menuOuvert ? isOpen : item.match(path)}
                    hasSubmenu={hasSubmenu}
                    isOpen={isOpen}
                    onClick={() => handleMenuClick(item)}
                  />
                  {isCompactNav && isOpen && item.children?.length ? (
                    <div
                      className="submenu-panel submenu-panel--inline"
                      role="region"
                      aria-label={`Sous-menu ${item.label}`}
                    >
                      <Submenu
                        items={item.children}
                        basePath={item.to}
                        variant="inline"
                        onNavigate={closeSubmenu}
                        onRequestClose={closeSubmenu}
                      />
                    </div>
                  ) : null}
                </div>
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
