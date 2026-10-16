import React, { useEffect, useRef, useState } from "react";
import SurfaceModal from "../../ui/SurfaceModal";
import ImagePreviewStub from "../../ui/ImagePreviewStub";

/** Formulaire d’édition produit (image fichier, champs métier). */
export default function ProductEditModal({ open, product, onClose, onSave }) {
  const [draft, setDraft] = useState(product || null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    setDraft(product || null);
  }, [product?.id]);

  if (!open || !draft) return null;

  const handleImageFile = (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      setDraft((d) => (d ? { ...d, image: dataUrl } : d));
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  return (
    <SurfaceModal open={open} onClose={onClose} ariaLabel="Modifier le produit">
      <div className="products-modal-header">
        <h3 className="products-modal-title">Modifier le produit</h3>
        <button type="button" className="products-modal-close" onClick={onClose} aria-label="Fermer">
          ✕
        </button>
      </div>

      <div className="product-edit-grid">
        <div className="product-edit-image">
          <ImagePreviewStub name={draft.name} src={draft.image} variant="xl" />
          <input ref={fileInputRef} type="file" accept="image/*" className="product-edit-image-input" onChange={handleImageFile} />
          <button type="button" className="product-edit-image-btn" onClick={() => fileInputRef.current?.click()}>
            {draft.image ? "Changer l’image" : "Ajouter une image"}
          </button>
        </div>

        <div className="product-edit-form">
          <div className="product-edit-toprow">
            <div className="product-edit-kv">
              <span className="product-detail-label">Statut</span>
              <button
                type="button"
                className={`product-edit-toggle ${draft.status === "Actif" ? "is-on" : ""}`}
                onClick={() => setDraft((d) => ({ ...d, status: d.status === "Actif" ? "Inactif" : "Actif" }))}
                aria-pressed={draft.status === "Actif"}
              >
                <span className="product-edit-toggle-knob" aria-hidden />
              </button>
            </div>
            <div className="product-edit-kv">
              <span className="product-detail-label">SKU</span>
              <span className="product-detail-chip">{draft.sku || "—"}</span>
            </div>
            <div className="product-edit-kv">
              <span className="product-detail-label">Stock</span>
              <span className="product-detail-value">{draft.stock ?? "—"}/pièces</span>
            </div>
          </div>

          <div className="product-edit-fields">
            <label className="product-edit-field">
              <span>Nom du produit</span>
              <input value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
            </label>
            <label className="product-edit-field">
              <span>Catégorie</span>
              <input value={draft.category} onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))} />
            </label>
            <label className="product-edit-field">
              <span>Prix de base</span>
              <input value={draft.price} onChange={(e) => setDraft((d) => ({ ...d, price: e.target.value }))} />
            </label>
            <label className="product-edit-field product-edit-field--full">
              <span>Description du produit</span>
              <textarea value={draft.description || ""} onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))} rows={3} />
            </label>
          </div>
        </div>
      </div>

      <div className="product-edit-footer">
        <div className="product-detail-price">{draft.price || "—"}</div>
        <button type="button" className="product-edit-save-btn" onClick={() => onSave(draft)}>
          Enregistrer
        </button>
      </div>
    </SurfaceModal>
  );
}
