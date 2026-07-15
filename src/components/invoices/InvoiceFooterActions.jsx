import React from "react";

/** Barre d’actions bas de page : prévisualisation uniquement (alignée à droite). */
export function InvoiceFooterActions({ previewLabel, onPreview }) {
  return (
    <div className="nouvelle-facture-footer nouvelle-facture-footer--preview-only">
      {previewLabel && onPreview ? (
        <button type="button" className="nouvelle-facture-btn-preview" onClick={onPreview}>
          {previewLabel}
        </button>
      ) : null}
    </div>
  );
}
