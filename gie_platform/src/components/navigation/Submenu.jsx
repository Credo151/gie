import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { NavLink, useLocation } from "react-router-dom";

const NESTED_GAP = 16;

function NestedFlyout({ open, anchorEl, children }) {
  const panelRef = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  const updatePosition = useCallback(() => {
    if (!anchorEl) return;

    const itemRect = anchorEl.getBoundingClientRect();
    const parentPanel = anchorEl.closest(".submenu-panel--floating");
    const parentRect = parentPanel?.getBoundingClientRect();
    const flyoutEl = panelRef.current;
    const flyoutHeight = flyoutEl?.offsetHeight ?? 0;

    /* Aligné verticalement sur l’item, horizontalement à droite du panneau parent (pas dessus). */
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

  if (!open) return null;

  return createPortal(
    <div
      ref={panelRef}
      className="submenu-panel submenu-panel--floating nested-submenu-panel--floating"
      style={{ top: pos.top, left: pos.left }}
      role="menu"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {children}
    </div>,
    document.body
  );
}

export default function Submenu({ items = [], basePath = "", onNavigate }) {
  const location = useLocation();
  const [activeNested, setActiveNested] = useState(null);
  const itemRefs = useRef({});
  const closeTimerRef = useRef(null);

  const base = basePath.replace(/\/$/, "");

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
  };

  useEffect(() => {
    const idx = items.findIndex(
      (it) =>
        it.submenu?.length &&
        it.submenu.some((sub) => location.pathname.startsWith(`${base}/${it.to}/${sub.to}`))
    );
    if (idx >= 0) setActiveNested(idx);
  }, [items, base, location.pathname]);

  useEffect(() => () => clearCloseTimer(), []);

  const nestedItem = activeNested != null ? items[activeNested] : null;
  const nestedAnchor = activeNested != null ? itemRefs.current[activeNested] : null;

  return (
    <nav className="submenu" aria-label="Sous-modules">
      <ul className="submenu__list">
        {items.map((it, idx) => {
          const hasNested = it.submenu && it.submenu.length > 0;
          const isNestedOpen = activeNested === idx;
          const fullPath = `${base}/${it.to}`;

          return (
            <li
              key={it.to}
              className="submenu__item"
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
                  role="button"
                  tabIndex={0}
                  aria-expanded={isNestedOpen}
                  aria-haspopup="menu"
                >
                  {it.icon ? <span className="submenu-icon">{it.icon}</span> : null}
                  <span className="submenu-label">{it.label}</span>
                </div>
              ) : (
                <NavLink
                  to={fullPath}
                  className={({ isActive }) => `submenu-link${isActive ? " active" : ""}`}
                  end
                  onClick={handleNavigate}
                >
                  {it.icon ? <span className="submenu-icon">{it.icon}</span> : null}
                  <span className="submenu-label">{it.label}</span>
                </NavLink>
              )}
            </li>
          );
        })}
      </ul>

      {nestedItem?.submenu?.length ? (
        <NestedFlyout open={activeNested != null} anchorEl={nestedAnchor}>
          <nav
            className="submenu"
            aria-label="Sous-options"
            onMouseEnter={clearCloseTimer}
            onMouseLeave={scheduleCloseNested}
          >
            <ul className="submenu__list submenu__list--nested">
              {nestedItem.submenu.map((subIt) => (
                <li key={subIt.to} className="submenu__item">
                  <NavLink
                    to={`${base}/${nestedItem.to}/${subIt.to}`}
                    className={({ isActive }) => `submenu-link${isActive ? " active" : ""}`}
                    onClick={handleNavigate}
                  >
                    <span className="submenu-label">{subIt.label}</span>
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
