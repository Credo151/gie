import React, { useEffect, useState } from "react";
import SurfaceModal from "../../../components/ui/SurfaceModal";

export default function PaiementItemModal({
  open,
  title,
  fields,
  initial,
  onClose,
  onSave,
}) {
  const [draft, setDraft] = useState(initial || {});

  useEffect(() => {
    if (!open) return;
    setDraft(initial || {});
  }, [open, initial]);

  if (!open) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const nomKey = fields.find((field) => field.required)?.key;
    if (nomKey && !String(draft[nomKey] || "").trim()) return;
    onSave({
      ...draft,
      statut: draft.statut === "Inactif" ? "Inactif" : "Actif",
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
          {fields.map((field) => {
            if (field.showWhen && !field.showWhen(draft)) return null;
            return (
            <label
              key={field.key}
              className={`product-edit-field${field.full ? " product-edit-field--full" : ""}`}
            >
              <span>{field.label}</span>
              {field.type === "select" ? (
                <select
                  className="crm-select"
                  value={draft[field.key] || ""}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                  }
                  required={field.required}
                >
                  {(field.options || []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  value={draft[field.key] || ""}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                  }
                  placeholder={field.placeholder || ""}
                  required={field.required}
                />
              )}
            </label>
            );
          })}
        </div>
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
