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
  warning = "",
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
      {warning ? (
        <p className="mx-auto mb-3 mt-0 max-w-[360px] rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] font-medium leading-snug text-amber-950">
          {warning}
        </p>
      ) : null}
      <button type="button" className="product-success-btn" onClick={onClose}>
        {buttonLabel}
      </button>
    </SurfaceModal>
  );
}
