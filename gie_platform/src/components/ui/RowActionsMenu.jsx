import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { computeFloatingPanelPosition } from "../../utils/floatingPanelPosition";
import { TableActionIcon } from "../icons/TableActionIcons";

const PANEL_Z = 1400;

/**
 * Menu contextuel ⋮ pour une ligne de tableau.
 * Panneau en portail sur `document.body` (position fixe) pour éviter le rognage par les tableaux en `overflow: hidden`).
 *
 * @param {Array<{ key: string, label: string, icon?: React.ReactNode|string, danger?: boolean, disabled?: boolean }>} items
 * @param {(key: string) => void} onAction
 * @param {"default"|"crm"} [variant]
 * @param {string} [panelClassName] — classes additionnelles sur le panneau portail (ex. largeur min. dédiée).
 */
export default function RowActionsMenu({
  open,
  onOpenChange,
  items,
  onAction,
  triggerLabel = "⋮",
  triggerClassName = "products-actions-trigger",
  variant = "default",
  panelClassName = "",
}) {
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const portalPanelRef = useRef(null);
  const [fixedPos, setFixedPos] = useState(null);

  const rootClass = variant === "crm" ? "products-actions-menu crm-row-actions" : "products-actions-menu";
  const panelClass = variant === "crm" ? "products-actions-panel crm-row-actions__panel" : "products-actions-panel";

  const reposition = useCallback(() => {
    if (!open) return;
    const btn = triggerRef.current;
    const panel = portalPanelRef.current;
    if (!btn || !panel) return;
    const br = btn.getBoundingClientRect();
    const measuredW = panel.offsetWidth;
    const measuredH = panel.offsetHeight;
    const pw = measuredW > 0 ? measuredW : 220;
    const ph =
      measuredH > 0
        ? measuredH
        : Math.min(items.length * 56 + 36, Math.floor(window.innerHeight * 0.55));
    setFixedPos(
      computeFloatingPanelPosition(br, pw, ph, {
        horizontalAlign: "right",
        minPanelWidth: 160,
        minPanelHeight: 72,
      })
    );
  }, [open, items]);

  useLayoutEffect(() => {
    if (!open) {
      setFixedPos(null);
      return;
    }
    reposition();
    let raf2 = 0;
    const id1 = requestAnimationFrame(() => {
      reposition();
      raf2 = requestAnimationFrame(() => reposition());
    });
    return () => {
      cancelAnimationFrame(id1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [open, items, reposition]);

  useEffect(() => {
    if (!open) return;
    const onReposition = () => reposition();
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [open, reposition]);

  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      const t = e.target;
      if (rootRef.current?.contains(t)) return;
      if (portalPanelRef.current?.contains(t)) return;
      onOpenChange(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open, onOpenChange]);

  const panelContent = items.map((item) => {
    const iconNode =
      typeof item.icon === "string" ? <TableActionIcon name={item.icon} /> : item.icon;
    const itemExtra = variant === "crm" ? " crm-row-actions__item" : "";
    return (
      <button
        key={item.key}
        type="button"
        className={`products-actions-item${item.danger ? " products-actions-item--danger" : ""}${itemExtra}`}
        role="menuitem"
        disabled={item.disabled}
        onClick={(e) => {
          e.stopPropagation();
          onOpenChange(false);
          onAction(item.key);
        }}
      >
        {iconNode ? <span className="products-actions-icon" aria-hidden>{iconNode}</span> : null}
        {item.label}
      </button>
    );
  });

  const portalPanel =
    open &&
    createPortal(
      <div
        ref={portalPanelRef}
        className={`${panelClass} products-actions-panel--portal${variant === "crm" ? " products-actions-panel--crm" : ""}${panelClassName ? ` ${panelClassName}` : ""}`.trim()}
        role="menu"
        style={
          fixedPos
            ? {
                position: "fixed",
                top: fixedPos.top,
                left: fixedPos.left,
                zIndex: PANEL_Z,
                visibility: "visible",
              }
            : {
                position: "fixed",
                top: -9999,
                left: 0,
                zIndex: PANEL_Z,
                visibility: "hidden",
                pointerEvents: "none",
              }
        }
      >
        {panelContent}
      </div>,
      document.body
    );

  return (
    <div className={rootClass} ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={triggerClassName}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          onOpenChange(!open);
        }}
      >
        {triggerLabel}
      </button>
      {portalPanel}
    </div>
  );
}
