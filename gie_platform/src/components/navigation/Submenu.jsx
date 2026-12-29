import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, NavLink, useLocation } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { useLanguage } from "../../i18n/LanguageContext";

const NESTED_GAP = 12;
const PANEL_EDGE = 12;
const FLYOUT_WIDTH = 264;

function NestedFlyout({ open, anchorEl, children, onKeyDown }) {
  const panelRef = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  const updatePosition = useCallback(() => {
    if (!anchorEl) return;

    const itemRect = anchorEl.getBoundingClientRect();
    const parentPanel = anchorEl.closest(".submenu-panel--floating");
    const parentRect = parentPanel?.getBoundingClientRect();
    const flyoutEl = panelRef.current;
    const flyoutHeight = flyoutEl?.offsetHeight ?? 0;
    const flyoutWidth = flyoutEl?.offsetWidth || FLYOUT_WIDTH;

    let top = itemRect.top;
    const maxTop = Math.max(PANEL_EDGE, window.innerHeight - flyoutHeight - PANEL_EDGE);
    top = Math.min(Math.max(PANEL_EDGE, top), maxTop);

    const preferredLeft = (parentRect?.right ?? itemRect.right) + NESTED_GAP;
    const maxLeft = Math.max(PANEL_EDGE, window.innerWidth - flyoutWidth - PANEL_EDGE);
    const left = Math.min(preferredLeft, maxLeft);

    setPos({ top, left });
  }, [anchorEl]);

  useEffect(() => {
    if (!open || !anchorEl) return undefined;

    updatePosition();
    requestAnimationFrame(updatePosition);

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, anchorEl, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const first = panelRef.current?.querySelector("a.submenu-link");
    first?.focus?.();
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      ref={panelRef}
      className="submenu-panel submenu-panel--floating nested-submenu-panel--floating"
      style={{ top: pos.top, left: pos.left }}
      role="menu"
      onMouseDown={(e) => e.stopPropagation()}
      onKeyDown={onKeyDown}
    >
      {children}
    </div>,
    document.body,
  );
}

function SubmenuIcon({ icon: Icon }) {
  if (!Icon) return null;
  if (React.isValidElement(Icon)) {
    return <span className="submenu-icon">{Icon}</span>;
  }
  return (
    <span className="submenu-icon">
      <Icon size={18} strokeWidth={1.75} aria-hidden />
    </span>
  );
}

function SubmenuBadge({ count }) {
  if (!count) return null;
  return (
    <span className="sidebar-item-badge submenu-link__badge" aria-hidden>
      {count}
    </span>
  );
}

export default function Submenu({
  items = [],
  basePath = "",
  onNavigate,
  onRequestClose,
  badges = {},
}) {
  const location = useLocation();
  const { tr } = useLanguage();
  const [activeNested, setActiveNested] = useState(null);
  const itemRefs = useRef({});
  const closeTimerRef = useRef(null);
  const rootRef = useRef(null);

  const base = basePath.replace(/\/$/, "");

  const resolvePath = (to) => {
    const segment = String(to || "").trim();
    if (!segment || segment === ".") return base;
    if (segment.startsWith("/")) return segment;
    if (segment.startsWith("?")) return `${base}${segment}`;
    return `${base}/${segment}`;
  };

  const usesQueryTabs = items.some((item) => String(item.to || "").includes("?"));

  const queryTabIsActive = (fullPath) => {
    const [path, query = ""] = String(fullPath || "").split("?");
    const currentPath = location.pathname.replace(/\/$/, "") || "/";
    const targetPath = path.replace(/\/$/, "") || "/";
    if (currentPath !== targetPath) return false;
    const current = new URLSearchParams(location.search);
    if (!query) {
      const tab = current.get("tab");
      return !tab || tab === "utilisateurs";
    }
    const wanted = new URLSearchParams(query);
    for (const [key, value] of wanted.entries()) {
      if (current.get(key) !== value) return false;
    }
    return true;
  };

  const handleNavigate = () => {
    onNavigate?.();
    setActiveNested(null);
  };

  const clearCloseTimer = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleCloseNested = () => {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => setActiveNested(null), 120);
  };

  const openNested = (index) => {
    clearCloseTimer();
    setActiveNested(index);
  };

  const handleNestedClick = (e, index) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveNested((prev) => (prev === index ? null : index));
  };

  const handleNestedKeyDown = (e, index) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleNestedClick(e, index);
    }
    if (e.key === "ArrowRight" && items[index]?.submenu?.length) {
      e.preventDefault();
      openNested(index);
    }
    if (e.key === "ArrowLeft" || e.key === "Escape") {
      e.preventDefault();
      if (activeNested != null) {
        setActiveNested(null);
        itemRefs.current[activeNested]
          ?.querySelector?.("[role='button'], a")
          ?.focus?.();
      } else {
        onRequestClose?.();
      }
    }
  };

  const handlePanelKeyDown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      if (activeNested != null) {
        setActiveNested(null);
      } else {
        onRequestClose?.();
      }
    }
  };

  useEffect(() => {
    const idx = items.findIndex(
      (it) =>
        it.submenu?.length &&
        it.submenu.some((sub) =>
          location.pathname.startsWith(`${base}/${it.to}/${sub.to}`),
        ),
    );
    if (idx >= 0) setActiveNested(idx);
  }, [items, base, location.pathname]);

  useEffect(() => () => clearCloseTimer(), []);

  const nestedItem = activeNested != null ? items[activeNested] : null;
  const nestedAnchor =
    activeNested != null ? itemRefs.current[activeNested] : null;

  return (
    <nav
      ref={rootRef}
      className="submenu"
      aria-label="Sous-modules"
      onKeyDown={handlePanelKeyDown}
    >
      <ul className="submenu__list" role="menu">
        {items.map((it, idx) => {
          const hasNested = it.submenu && it.submenu.length > 0;
          const isNestedOpen = activeNested === idx;
          const fullPath = resolvePath(it.to);
          const badge = badges[it.to] || null;

          return (
            <li
              key={it.to}
              className="submenu__item"
              role="none"
              ref={(el) => {
                itemRefs.current[idx] = el;
              }}
              onMouseEnter={hasNested ? () => openNested(idx) : undefined}
              onMouseLeave={hasNested ? scheduleCloseNested : undefined}
            >
              {hasNested ? (
                <div
                  className={`submenu-link submenu-link--expandable${isNestedOpen ? " active" : ""}`}
                  onClick={(e) => handleNestedClick(e, idx)}
                  onKeyDown={(e) => handleNestedKeyDown(e, idx)}
                  role="menuitem"
                  tabIndex={0}
                  aria-expanded={isNestedOpen}
                  aria-haspopup="menu"
                >
                  <SubmenuIcon icon={it.icon} />
                  <span className="submenu-label">{tr(it.label)}</span>
                  <SubmenuBadge count={badge} />
                  <ChevronRight
                    className="submenu-link__chevron"
                    size={14}
                    strokeWidth={2}
                    aria-hidden
                  />
                </div>
              ) : usesQueryTabs ? (
                <Link
                  to={fullPath}
                  className={`submenu-link${queryTabIsActive(fullPath) ? " active" : ""}`}
                  role="menuitem"
                  aria-current={queryTabIsActive(fullPath) ? "page" : undefined}
                  aria-label={
                    badge
                      ? `${tr(it.label)}, ${badge}`
                      : undefined
                  }
                  onClick={handleNavigate}
                >
                  <SubmenuIcon icon={it.icon} />
                  <span className="submenu-label">{tr(it.label)}</span>
                  <SubmenuBadge count={badge} />
                </Link>
              ) : (
                <NavLink
                  to={fullPath}
                  className={({ isActive }) =>
                    `submenu-link${isActive ? " active" : ""}`
                  }
                  end
                  role="menuitem"
                  aria-label={
                    badge
                      ? `${tr(it.label)}, ${badge}`
                      : undefined
                  }
                  onClick={handleNavigate}
                >
                  <SubmenuIcon icon={it.icon} />
                  <span className="submenu-label">{tr(it.label)}</span>
                  <SubmenuBadge count={badge} />
                </NavLink>
              )}
            </li>
          );
        })}
      </ul>

      {nestedItem?.submenu?.length ? (
        <NestedFlyout
          open={activeNested != null}
          anchorEl={nestedAnchor}
          onKeyDown={handlePanelKeyDown}
        >
          <nav
            className="submenu"
            aria-label="Sous-options"
            onMouseEnter={clearCloseTimer}
            onMouseLeave={scheduleCloseNested}
          >
            <ul className="submenu__list submenu__list--nested" role="menu">
              {nestedItem.submenu.map((subIt) => (
                <li key={subIt.to} className="submenu__item" role="none">
                  <NavLink
                    to={`${base}/${nestedItem.to}/${subIt.to}`}
                    className={({ isActive }) =>
                      `submenu-link${isActive ? " active" : ""}`
                    }
                    role="menuitem"
                    onClick={handleNavigate}
                  >
                    <span className="submenu-label">{tr(subIt.label)}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </NestedFlyout>
      ) : null}
    </nav>
  );
}
