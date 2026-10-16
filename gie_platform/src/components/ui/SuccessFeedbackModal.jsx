import React from "react";
import SurfaceModal from "./SurfaceModal";

const DELETE_SUCCESS_SRC = `${import.meta.env.BASE_URL}images/delete/delete_succes.svg`;

/** Modale de succès après suppression (présentation identique partout). */
export default function SuccessFeedbackModal({
  open,
  onClose,
  title = "Supprimer avec succès",
  buttonLabel = "Fermer",
  ariaLabel,
}) {
  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className="products-modal--center products-modal--delete-surface"
      ariaLabel={ariaLabel}
    >
      <div className="product-success-icon" aria-hidden>
        <img className="product-success-icon-img" src={DELETE_SUCCESS_SRC} alt="" width={80} height={80} />
      </div>
      <h3 className="product-success-title">{title}</h3>
      <button type="button" className="product-success-btn" onClick={onClose}>
        {buttonLabel}
      </button>
    </SurfaceModal>
  );
}
