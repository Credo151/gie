import React, { useEffect, useState } from "react";
import SurfaceModal from "../../ui/SurfaceModal";
import authService from "../../../services/authService";

/**
 * Modale validation / refus d'une demande de congé (Figma 1546-31023).
 */
export default function CongeValidationModal({ open, conge, onClose, onConfirm }) {
  const [commentaire, setCommentaire] = useState("");
  const [action, setAction] = useState(null);

  useEffect(() => {
    if (!open) {
      setCommentaire("");
      setAction(null);
    }
  }, [open]);

  if (!open || !conge) return null;

  const handleConfirm = () => {
    if (!action) return;
    const user = authService.getUser();
    const validePar =
      user?.fullName?.trim() ||
      user?.username?.trim() ||
      "Responsable RH";
    onConfirm?.({
      statut: action === "valider" ? "Validé" : "Refusé",
      commentaireRh: commentaire.trim(),
      validePar,
    });
    onClose?.();
  };

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className="rh-conge-validation-modal"
      ariaLabel="Valider ou refuser la demande de congé"
    >
      <div className="rh-conge-validation__header">
        <h3 className="rh-conge-validation__title">Traitement de la demande</h3>
        <button type="button" className="products-modal-close" onClick={onClose} aria-label="Fermer">
          ✕
        </button>
      </div>

      <div className="rh-conge-validation__summary">
        <p>
          <strong>Employé :</strong> {conge.fullName}
        </p>
        <p>
          <strong>Type :</strong> {conge.typeConge}
        </p>
        <p>
          <strong>Période :</strong> {conge.dateDebutLabel} — {conge.dateFinLabel} ({conge.nbJours} jour
          {conge.nbJours > 1 ? "s" : ""})
        </p>
        <p>
          <strong>Motif :</strong> {conge.motif || "—"}
        </p>
      </div>

      <label className="rh-conge-validation__field" htmlFor="rh-conge-commentaire">
        <span>Commentaire RH</span>
        <textarea
          id="rh-conge-commentaire"
          className="rh-textarea"
          rows={4}
          placeholder="Ajouter un commentaire (optionnel)"
          value={commentaire}
          onChange={(e) => setCommentaire(e.target.value)}
        />
      </label>

      <div className="rh-conge-validation__choices">
        <button
          type="button"
          className={`rh-conge-validation__choice${action === "valider" ? " rh-conge-validation__choice--active" : ""}`}
          onClick={() => setAction("valider")}
        >
          Valider la demande
        </button>
        <button
          type="button"
          className={`rh-conge-validation__choice rh-conge-validation__choice--danger${action === "refuser" ? " rh-conge-validation__choice--active" : ""}`}
          onClick={() => setAction("refuser")}
        >
          Refuser la demande
        </button>
      </div>

      <div className="rh-conge-validation__footer">
        <button type="button" className="rh-conge-btn rh-conge-btn--outline" onClick={onClose}>
          Annuler
        </button>
        <button
          type="button"
          className="rh-conge-btn rh-conge-btn--primary"
          disabled={!action}
          onClick={handleConfirm}
        >
          Confirmer
        </button>
      </div>
    </SurfaceModal>
  );
}
