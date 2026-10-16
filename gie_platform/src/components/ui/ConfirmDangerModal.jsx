import React from "react";
import SurfaceModal from "./SurfaceModal";

const DELETE_TRASH_SRC = `${import.meta.env.BASE_URL}images/delete/delete_poub.svg`;

const SUBJECT_TITLES = {
  produit: "Supprimer ce produit ?",
  categorie: "Supprimer cette catégorie ?",
  client: "Supprimer ce client ?",
  groupe: "Supprimer ce groupe ?",
  facture: "Supprimer cette facture ?",
  document: "Supprimer ce document ?",
  employe: "Supprimer cet employé ?",
  departement: "Supprimer ce département ?",
  filiale: "Modifier le statut de la filiale ?",
};

/**
 * Modale de confirmation destructive (suppression, etc.).
 * @param {keyof typeof SUBJECT_TITLES} [subjectType] — titre standard selon l’entité ; sinon utiliser `title`.
 */
export default function ConfirmDangerModal({
  open,
  onCancel,
  onConfirm,
  subjectType,
  title,
  message,
  confirmLabel = "Supprimer",
  cancelLabel = "Annuler",
  ariaLabel,
}) {
  const resolvedTitle =
    subjectType && SUBJECT_TITLES[subjectType] != null ? SUBJECT_TITLES[subjectType] : title;

  return (
    <SurfaceModal
      open={open}
      onClose={onCancel}
      className="products-modal--center products-modal--delete-surface"
      ariaLabel={ariaLabel}
    >
      <div className="product-delete-icon" aria-hidden>
        <img className="product-delete-icon-img" src={DELETE_TRASH_SRC} alt="" width={72} height={72} />
      </div>
      <h3 className="product-delete-title">{resolvedTitle}</h3>
      <p className="product-delete-text">{message}</p>
      <div className="product-delete-actions">
        <button type="button" className="product-delete-btn product-delete-btn--cancel" onClick={onCancel}>
          {cancelLabel}
        </button>
        <button type="button" className="product-delete-btn product-delete-btn--danger" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </SurfaceModal>
  );
}
