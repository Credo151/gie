import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import "../../styles/ui-tokens.css";
import "../../styles/components.css";

/**
 * Composant Modal (Popup) Modulaire
 * 
 * @param {boolean} isOpen - État d'ouverture
 * @param {function} onClose - Gestionnaire de fermeture
 * @param {string} title - Titre du modal
 * @param {React.ReactNode} footer - Contenu du pied de page
 * @param {string} size - 'sm' | 'md' | 'lg' | 'full'
 */
const Modal = ({
  isOpen,
  onClose,
  title,
  children,
  footer,
  size = "md",
  className = "",
  showCloseButton = true,
  jsx,
  ...props
}) => {
  // Empêcher le scroll du body quand le modal est ouvert
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  const modalSizeClass = `ui-modal-card--${size}`;

  return createPortal(
    <div className="ui-modal-overlay" onClick={handleOverlayClick}>
      <div className={`ui-modal-card ${modalSizeClass} ${className}`}>
        {/* Modal Header */}
        <div className="ui-modal-header">
          {title && <h2 className="ui-modal-title">{title}</h2>}
          {showCloseButton && (
            <button className="ui-modal-close-btn" onClick={onClose} aria-label="Fermer">
              ✕
            </button>
          )}
        </div>

        {/* Modal Body */}
        <div className="ui-modal-body">
          {children}
        </div>

        {/* Modal Footer */}
        {footer && (
          <div className="ui-modal-footer">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default Modal;
