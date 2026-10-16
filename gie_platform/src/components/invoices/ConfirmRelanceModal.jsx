import React from "react";

/**
 * Confirmation envoi relance mail ou SMS.
 * @param {boolean} open
 * @param {'mail'|'sms'} type
 * @param {string} clientName
 * @param {string} contact — email ou numéro affiché
 * @param {() => void} onConfirm
 * @param {() => void} onCancel
 */
export function ConfirmRelanceModal({ open, type, clientName, contact, onConfirm, onCancel }) {
  if (!open) return null;

  const isMail = type === "mail";
  const message = isMail
    ? `Envoyer un e-mail à ${clientName} (${contact}) avec le lien de paiement de la facture ?`
    : `Envoyer un SMS rappel au client ${clientName} : ${contact}`;

  return (
    <div
      className="relance-modal-backdrop"
      role="presentation"
      onClick={onCancel}
      onKeyDown={(e) => e.key === "Escape" && onCancel()}
    >
      <div
        className="relance-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="relance-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <p id="relance-modal-title" className="relance-modal__text">
          {message}
        </p>
        <div className="relance-modal__actions">
          <button type="button" className="relance-modal__btn relance-modal__btn--secondary" onClick={onCancel}>
            Non
          </button>
          <button type="button" className="relance-modal__btn relance-modal__btn--primary" onClick={onConfirm}>
            Oui
          </button>
        </div>
      </div>
    </div>
  );
}
