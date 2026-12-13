import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { NavLink, useLocation } from "react-router-dom";
import { ChevronRight } from "lucide-react";

const NESTED_GAP = 16;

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

    let top = itemRect.top;
    const left = (parentRect?.right ?? itemRect.right) + NESTED_GAP;
    const maxTop = Math.max(16, window.innerHeight - flyoutHeight - 16);
    top = Math.min(Math.max(16, top), maxTop);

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

/**
 * @param {{
 *   items?: Array,
 *   basePath?: string,
 *   onNavigate?: () => void,
 *   onRequestClose?: () => void,
 *   variant?: "flyout" | "inline",
 * }} props
 */
export default function Submenu({
  items = [],
  basePath = "",
  onNavigate,
  onRequestClose,
  variant = "flyout",
}) {
  const location = useLocation();
  const [activeNested, setActiveNested] = useState(null);
  const itemRefs = useRef({});
  const closeTimerRef = useRef(null);
  const rootRef = useRef(null);
  const isInline = variant === "inline";

  const base = basePath.replace(/\/$/, "");

  const resolvePath = (to) => {
    const segment = String(to || "").trim();
    if (!segment || segment === ".") return base;
    if (segment.startsWith("/")) return segment;
    return `${base}/${segment}`;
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
    if (isInline) return;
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
    if (!isInline && e.key === "ArrowRight" && items[index]?.submenu?.length) {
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

  const nestedLinks =
    nestedItem?.submenu?.length > 0 ? (
      <ul
        className={`submenu__list submenu__list--nested${
          isInline ? " submenu__list--nested-inline" : ""
        }`}
        role="menu"
      >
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
              <span className="submenu-label">{subIt.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    ) : null;

  return (
    <nav
      ref={rootRef}
      className={`submenu${isInline ? " submenu--inline" : ""}`}
      aria-label="Sous-modules"
      onKeyDown={handlePanelKeyDown}
    >
      <ul className="submenu__list" role="menu">
        {items.map((it, idx) => {
          const hasNested = it.submenu && it.submenu.length > 0;
          const isNestedOpen = activeNested === idx;
          const fullPath = resolvePath(it.to);

          return (
            <li
              key={it.to}
              className="submenu__item"
              role="none"
              ref={(el) => {
                itemRefs.current[idx] = el;
              }}
              onMouseEnter={
                hasNested && !isInline ? () => openNested(idx) : undefined
              }
              onMouseLeave={
                hasNested && !isInline ? scheduleCloseNested : undefined
              }
            >
              {hasNested ? (
                <>
                  <div
                    className={`submenu-link submenu-link--expandable${
                      isNestedOpen ? " active" : ""
                    }`}
                    onClick={(e) => handleNestedClick(e, idx)}
                    onKeyDown={(e) => handleNestedKeyDown(e, idx)}
                    role="menuitem"
                    tabIndex={0}
                    aria-expanded={isNestedOpen}
                    aria-haspopup="menu"
                  >
                    <SubmenuIcon icon={it.icon} />
                    <span className="submenu-label">{it.label}</span>
                    <ChevronRight
                      className={`submenu-link__chevron${
                        isNestedOpen ? " is-open" : ""
                      }`}
                      size={14}
                      strokeWidth={2}
                      aria-hidden
                    />
                  </div>
                  {isInline && isNestedOpen ? nestedLinks : null}
                </>
              ) : (
                <NavLink
                  to={fullPath}
                  className={({ isActive }) =>
                    `submenu-link${isActive ? " active" : ""}`
                  }
                  end
                  role="menuitem"
                  onClick={handleNavigate}
                >
                  <SubmenuIcon icon={it.icon} />
                  <span className="submenu-label">{it.label}</span>
                </NavLink>
              )}
            </li>
          );
        })}
      </ul>

      {!isInline && nestedItem?.submenu?.length ? (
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
            {nestedLinks}
          </nav>
        </NestedFlyout>
      ) : null}
    </nav>
  );
}
