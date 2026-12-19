import React, { useEffect, useRef, useState } from "react";
import SurfaceModal from "../../ui/SurfaceModal";
import ImagePreviewStub from "../../ui/ImagePreviewStub";

/**
 * Formulaire produit (image fichier, champs métier).
 * `mode="create"` : nouveau produit (SKU et stock saisissables, nom obligatoire).
 */
export default function ProductEditModal({
  open,
  product,
  onClose,
  onSave,
  mode = "edit",
  categories = [],
}) {
  const isCreate = mode === "create";
  const [draft, setDraft] = useState(product || null);
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);

  useEffect(() => {
    setDraft(product || null);
    setError("");
  }, [product?.id]);

  if (!open || !draft) return null;

  const categoryNames = categories
    .map((category) => (typeof category === "string" ? category : category?.nom))
    .filter(Boolean);
  const categoryOptions = [...new Set(
    draft.category && !categoryNames.includes(draft.category)
      ? [draft.category, ...categoryNames]
      : categoryNames,
  )];

  const handleSave = () => {
    if (isCreate && !String(draft.name || "").trim()) {
      setError("Le nom du produit est obligatoire.");
      return;
    }
    setError("");
    onSave(
      isCreate
        ? {
            ...draft,
            name: String(draft.name).trim(),
            sku: String(draft.sku || "").trim(),
            category: String(draft.category || "").trim(),
            price: String(draft.price || "").trim(),
            stock: Math.max(0, Number(draft.stock) || 0),
          }
        : draft,
    );
  };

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
    <SurfaceModal
      open={open}
      onClose={onClose}
      ariaLabel={isCreate ? "Nouveau produit" : "Modifier le produit"}
    >
      <div className="products-modal-header">
        <h3 className="products-modal-title">{isCreate ? "Nouveau produit" : "Modifier le produit"}</h3>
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
            {!isCreate ? (
              <>
                <div className="product-edit-kv">
                  <span className="product-detail-label">SKU</span>
                  <span className="product-detail-chip">{draft.sku || "—"}</span>
                </div>
                <div className="product-edit-kv">
                  <span className="product-detail-label">Stock</span>
                  <span className="product-detail-value">{draft.stock ?? "—"}/pièces</span>
                </div>
              </>
            ) : null}
          </div>

          <div className="product-edit-fields">
            <label className="product-edit-field">
              <span>Nom du produit{isCreate ? " *" : ""}</span>
              <input
                value={draft.name}
                onChange={(e) => {
                  setDraft((d) => ({ ...d, name: e.target.value }));
                  if (error) setError("");
                }}
                placeholder={isCreate ? "Ex. Ordinateur portable" : undefined}
                autoFocus={isCreate}
                aria-invalid={error ? true : undefined}
              />
            </label>
            <label className="product-edit-field">
              <span>Catégorie</span>
              <select
                value={draft.category || ""}
                onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))}
              >
                <option value="">Sans catégorie</option>
                {categoryOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {isCreate ? (
              <>
                <label className="product-edit-field">
                  <span>SKU</span>
                  <input
                    value={draft.sku}
                    onChange={(e) => setDraft((d) => ({ ...d, sku: e.target.value }))}
                    placeholder="Généré automatiquement si vide"
                  />
                </label>
                <label className="product-edit-field">
                  <span>Stock initial (pièces)</span>
                  <input
                    type="number"
                    min="0"
                    inputMode="numeric"
                    value={draft.stock}
                    onChange={(e) => setDraft((d) => ({ ...d, stock: e.target.value }))}
                  />
                </label>
              </>
            ) : null}
            <label className="product-edit-field">
              <span>Prix de base</span>
              <input
                value={draft.price}
                onChange={(e) => setDraft((d) => ({ ...d, price: e.target.value }))}
                placeholder={isCreate ? "Ex. 120 000 FCFA" : undefined}
              />
            </label>
            <label className="product-edit-field product-edit-field--full">
              <span>Description du produit</span>
              <textarea value={draft.description || ""} onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))} rows={3} />
            </label>
          </div>
          {error ? (
            <p role="alert" style={{ margin: "8px 0 0", color: "#dc2626", fontSize: 13 }}>
              {error}
            </p>
          ) : null}
        </div>
      </div>

      <div className="product-edit-footer">
        <div className="product-detail-price">{draft.price || "—"}</div>
        <button type="button" className="product-edit-save-btn" onClick={handleSave}>
          {isCreate ? "Créer le produit" : "Enregistrer"}
        </button>
      </div>
    </SurfaceModal>
  );
}
