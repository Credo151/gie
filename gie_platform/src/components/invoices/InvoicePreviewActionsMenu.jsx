import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { computeFloatingPanelPosition } from "../../utils/floatingPanelPosition";
import {
  EditIcon,
  RefreshIcon,
  DownloadIcon,
  PrinterIcon,
  CoinsIcon,
  MailIcon,
  PhoneIcon,
  TrashIcon,
} from "../OptionAction/InvoiceActionIcons";

const PANEL_Z = 1400;

const IconMore = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
    <circle cx="12" cy="6" r="1.75" fill="currentColor" />
    <circle cx="12" cy="12" r="1.75" fill="currentColor" />
    <circle cx="12" cy="18" r="1.75" fill="currentColor" />
  </svg>
);

const DEFAULT_ITEMS = [
  { id: "edit", label: "Editer la facture", icon: EditIcon },
  { id: "status", label: "Changer le statut", icon: RefreshIcon },
  { id: "download", label: "Télécharger facture", icon: DownloadIcon },
  { id: "print", label: "Imprimer la facture", icon: PrinterIcon },
  { id: "pay", label: "Payer la facture", icon: CoinsIcon },
  { id: "mail", label: "Faire une relance par mail", icon: MailIcon },
  { id: "sms", label: "Faire une relance par SMS", icon: PhoneIcon },
  { id: "delete", label: "Supprimer la facture", icon: TrashIcon, danger: true },
];

/**
 * Menu ⋮ des actions sur l’aperçu facture (maquette).
 * Panneau en portail avec le même positionnement que les menus de ligne (retournement vertical).
 */
export function InvoicePreviewActionsMenu({ items = DEFAULT_ITEMS, onAction }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const portalPanelRef = useRef(null);
  const [fixedPos, setFixedPos] = useState(null);

  const reposition = useCallback(() => {
    if (!open) return;
    const btn = triggerRef.current;
    const panel = portalPanelRef.current;
    if (!btn || !panel) return;
    const br = btn.getBoundingClientRect();
    const measuredW = panel.offsetWidth;
    const measuredH = panel.offsetHeight;
    const pw = measuredW > 0 ? measuredW : 280;
    const ph =
      measuredH > 0
        ? measuredH
        : Math.min(items.length * 52 + 24, Math.floor(window.innerHeight * 0.55));
    setFixedPos(
      computeFloatingPanelPosition(br, pw, ph, {
        horizontalAlign: "right",
        minPanelWidth: 260,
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
      setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const panelBody = items.map((item) => {
    const Icon = item.icon;
    return (
      <button
        key={item.id}
        type="button"
        role="menuitem"
        className={`invoice-preview-actions-item${item.danger ? " invoice-preview-actions-item--danger" : ""}`}
        onClick={() => {
          onAction?.(item.id);
          setOpen(false);
        }}
      >
        {Icon && (
          <span className="invoice-preview-actions-item-icon" aria-hidden>
            <Icon />
          </span>
        )}
        <span>{item.label}</span>
      </button>
    );
  });

  const portalPanel =
    open &&
    createPortal(
      <div
        ref={portalPanelRef}
        className="invoice-preview-actions-panel invoice-preview-actions-panel--portal"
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
        {panelBody}
      </div>,
      document.body
    );

  return (
    <div className="invoice-preview-actions-menu" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="invoice-preview-actions-trigger"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Actions sur la facture"
        onClick={() => setOpen((v) => !v)}
      >
        <IconMore />
      </button>
      {portalPanel}
    </div>
  );
}
