import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import "../../styles/produits.css";

/**
 * Modale plein écran (fond assombri) — styles `products-modal*` dans `produits.css` (chargés ici pour usage autonome).
 */
export default function SurfaceModal({ open, onClose, children, className = "", ariaLabel }) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="products-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className={`products-modal ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}
