import React, { useEffect, useState } from "react";
import SurfaceModal from "../../components/ui/SurfaceModal";

export default function GroupeItemModal({
  open,
  title,
  initial,
  onClose,
  onSave,
}) {
  const [draft, setDraft] = useState({
    name: "",
    status: "Actif",
  });
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setDraft({
      name: initial?.name || "",
      status: initial?.status === "Inactif" ? "Inactif" : "Actif",
    });
    setError("");
  }, [open, initial]);

  if (!open) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const name = String(draft.name || "").trim();
    if (!name) {
      setError("Le nom du groupe est requis.");
      return;
    }
    onSave({
      name,
      status: draft.status === "Inactif" ? "Inactif" : "Actif",
    });
  };

  return (
    <SurfaceModal open={open} onClose={onClose} ariaLabel={title}>
      <div className="products-modal-header">
        <h3 className="products-modal-title">{title}</h3>
        <button
          type="button"
          className="products-modal-close"
          onClick={onClose}
          aria-label="Fermer"
        >
          ✕
        </button>
      </div>
      <form className="product-edit-form" onSubmit={handleSubmit}>
        <div className="product-edit-fields">
          <label className="product-edit-field product-edit-field--full">
            <span>Nom du groupe</span>
            <input
              value={draft.name}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, name: e.target.value }));
                setError("");
              }}
              placeholder="Ex. Groupe VIP"
              required
              autoFocus
            />
          </label>
          <label className="product-edit-field">
            <span>Statut</span>
            <select
              className="crm-select"
              value={draft.status}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, status: e.target.value }))
              }
            >
              <option value="Actif">Actif</option>
              <option value="Inactif">Inactif</option>
            </select>
          </label>
        </div>
        {error ? <p className="admin-feedback" style={{ color: "#ed3c14" }}>{error}</p> : null}
        <div className="product-edit-actions">
          <button type="button" className="btn-outline" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="btn-primary">
            Enregistrer
          </button>
        </div>
      </form>
    </SurfaceModal>
  );
}
