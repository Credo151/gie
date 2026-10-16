import React from "react";

/**
 * Header facture : bouton retour + titre + action principale optionnelle (droite)
 */
export function InvoiceHeader({
  title,
  onBack,
  primaryActionLabel,
  onPrimaryAction,
  primaryDisabled = false,
}) {
  const showPrimary = Boolean(primaryActionLabel && onPrimaryAction);

  return (
    <div className="nouvelle-facture-header">
      <button
        type="button"
        className="nouvelle-facture-back"
        onClick={onBack}
        aria-label="Retour"
      >
        ←
      </button>
      <h1 className="nouvelle-facture-title">{title}</h1>
      {showPrimary ? (
        <button
          type="button"
          className="nouvelle-facture-btn-create"
          onClick={onPrimaryAction}
          disabled={primaryDisabled}
        >
          {primaryActionLabel}
        </button>
      ) : null}
    </div>
  );
}
