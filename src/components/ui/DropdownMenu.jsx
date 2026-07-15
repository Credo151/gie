import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { computeFloatingPanelPosition } from "../../utils/floatingPanelPosition";
import "../../styles/ui-tokens.css";
import "../../styles/components.css";

const MENU_Z = 1350;

/**
 * Composant DropdownMenu — panneau en portail (position fixe) avec retournement
 * vertical si le menu dépasse le bas de la fenêtre.
 *
 * @param {React.ReactNode} trigger - L'élément qui ouvre le menu
 * @param {Array} items - Liste d'objets { label, onClick, icon, danger, disabled, type?: 'separator' }
 */
const DropdownMenu = ({
  trigger,
  items = [],
  align = "left",
  className = "",
  /** Classes appliquées au panneau portail (ex. `actions-dropdown` pour le style liste factures). */
  menuClassName = "",
  jsx,
  ...props
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerWrapRef = useRef(null);
  const portalMenuRef = useRef(null);
  const [fixedPos, setFixedPos] = useState(null);

  const horizontalAlign = align === "right" ? "right" : "left";

  const reposition = useCallback(() => {
    if (!isOpen) return;
    const wrap = triggerWrapRef.current;
    const menu = portalMenuRef.current;
    if (!wrap || !menu) return;
    const br = wrap.getBoundingClientRect();
    const measuredW = menu.offsetWidth;
    const measuredH = menu.offsetHeight;
    const pw = measuredW > 0 ? measuredW : 200;
    const ph =
      measuredH > 0
        ? measuredH
        : Math.min(items.filter((i) => i.type !== "separator").length * 48 + 24, Math.floor(window.innerHeight * 0.5));
    setFixedPos(
      computeFloatingPanelPosition(br, pw, ph, {
        horizontalAlign,
        minPanelWidth: 180,
        minPanelHeight: 48,
      })
    );
  }, [isOpen, items, horizontalAlign]);

  useLayoutEffect(() => {
    if (!isOpen) {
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
  }, [isOpen, items, reposition]);

  useEffect(() => {
    if (!isOpen) return;
    const onReposition = () => reposition();
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [isOpen, reposition]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      const t = event.target;
      if (rootRef.current?.contains(t)) return;
      if (portalMenuRef.current?.contains(t)) return;
      setIsOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const menuInner = items.map((item, index) =>
    item.type === "separator" ? (
      <div key={index} className="ui-dropdown-separator" />
    ) : (
      <button
        key={index}
        className={`ui-dropdown-item ${item.danger ? "danger" : ""}`}
        disabled={item.disabled}
        onClick={() => {
          item.onClick?.();
          setIsOpen(false);
        }}
      >
        {item.icon && <span className="ui-dropdown-icon">{item.icon}</span>}
        <span className="ui-dropdown-label">{item.label}</span>
      </button>
    )
  );

  const portalClass = `ui-dropdown-menu ui-dropdown-menu--${align} ui-dropdown-menu--portal${menuClassName ? ` ${menuClassName}` : ""}`;

  const portalNode =
    isOpen &&
    createPortal(
      <div
        ref={portalMenuRef}
        className={portalClass.trim()}
        role="menu"
        style={
          fixedPos
            ? {
                position: "fixed",
                top: fixedPos.top,
                left: fixedPos.left,
                zIndex: MENU_Z,
                visibility: "visible",
              }
            : {
                position: "fixed",
                top: -9999,
                left: 0,
                zIndex: MENU_Z,
                visibility: "hidden",
                pointerEvents: "none",
              }
        }
      >
        {menuInner}
      </div>,
      document.body
    );

  return (
    <div className={`ui-dropdown ${className}`} ref={rootRef}>
      <div
        ref={triggerWrapRef}
        className="ui-dropdown-trigger"
        onClick={() => setIsOpen(!isOpen)}
      >
        {trigger}
      </div>
      {portalNode}
    </div>
  );
};

export default DropdownMenu;
