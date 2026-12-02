import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import SurfaceModal from "../../components/ui/SurfaceModal";
import StatusPill from "../../components/ui/StatusPill";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import { TableActionIcon } from "../../components/icons/TableActionIcons";
import { SAMPLE_PRODUCTS } from "../../mocks/productsSample";
import { SAMPLE_CATEGORIES } from "../../mocks/categoriesSample";
import "../../styles/produits.css";

function CategoryEditModal({ open, category, onClose, onSave }) {
  const [draft, setDraft] = useState(category || null);

  useEffect(() => {
    if (!open) return;
    setDraft(category || null);
  }, [open, category?.id]);

  if (!open || !draft) return null;

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      ariaLabel="Modifier la catégorie"
    >
      <div className="products-modal-header">
        <h3 className="products-modal-title">Modifier la catégorie</h3>
        <button
          type="button"
          className="products-modal-close"
          onClick={onClose}
          aria-label="Fermer"
        >
          ✕
        </button>
      </div>

      <div className="product-edit-form">
        <div className="product-edit-toprow">
          <div className="product-detail-kv">
            <span className="product-detail-label">Statut</span>
            <button
              type="button"
              className={`product-edit-toggle ${draft.statut === "Actif" ? "is-on" : ""}`}
              onClick={() =>
                setDraft((d) => ({
                  ...d,
                  statut: d.statut === "Actif" ? "Inactif" : "Actif",
                }))
              }
              aria-pressed={draft.statut === "Actif"}
            >
              <span className="product-edit-toggle-knob" aria-hidden />
            </button>
          </div>
          <div className="product-detail-kv">
            <span className="product-detail-label">SKU</span>
            <span className="product-detail-chip">{draft.sku || "—"}</span>
          </div>
        </div>

        <div className="product-edit-fields">
          <label className="product-edit-field product-edit-field--full">
            <span>Nom de la catégorie</span>
            <input
              value={draft.nom}
              onChange={(e) => setDraft((d) => ({ ...d, nom: e.target.value }))}
              placeholder="Catégorie du produit"
            />
          </label>
          <label className="product-edit-field product-edit-field--full">
            <span>Parent</span>
            <input
              value={draft.parent === "—" ? "" : draft.parent}
              onChange={(e) =>
                setDraft((d) => ({ ...d, parent: e.target.value }))
              }
              placeholder="Parent (si sous-catégorie)"
            />
          </label>
          <label className="product-edit-field product-edit-field--full">
            <span>Description</span>
            <textarea
              value={draft.description || ""}
              onChange={(e) =>
                setDraft((d) => ({ ...d, description: e.target.value }))
              }
              rows={4}
              placeholder="Description sur le produit"
            />
          </label>
        </div>

        <div className="product-edit-footer">
          <button
            type="button"
            className="product-delete-btn product-delete-btn--cancel"
            onClick={onClose}
          >
            Annuler
          </button>
          <button
            type="button"
            className="product-edit-save-btn"
            onClick={() =>
              onSave({
                ...draft,
                parent: draft.parent?.trim() ? draft.parent.trim() : "—",
              })
            }
          >
            Enregistrer
          </button>
        </div>
      </div>
    </SurfaceModal>
  );
}

export default function CategoryDetails() {
  const navigate = useNavigate();
  const { id } = useParams();

  const initialCategory = useMemo(
    () => SAMPLE_CATEGORIES.find((c) => String(c.id) === String(id)) || null,
    [id],
  );

  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [category, setCategory] = useState(initialCategory);
  const [editOpen, setEditOpen] = useState(false);

  const categoryProducts = useMemo(
    () => SAMPLE_PRODUCTS.filter((p) => p.category === initialCategory?.nom),
    [initialCategory?.nom],
  );

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory?.id]);

  if (!category) {
    return (
      <div style={{ padding: 20 }}>
        <div style={{ color: "var(--brand-primary, #2563EB)", fontSize: 13, marginBottom: 6 }}>
          Gestion produits /{" "}
          <span style={{ color: "var(--brand-primary, #2563EB)" }}>Catégories</span> / Détails
        </div>
        <h3 style={{ margin: 0, color: "#23140f" }}>Détails</h3>
        <p style={{ marginTop: 12, color: "var(--brand-primary, #2563EB)" }}>
          Catégorie introuvable.{" "}
          <button
            type="button"
            className="btn-outline"
            onClick={() => navigate("/admin/gestion-produits/categories")}
          >
            Retour
          </button>
        </p>
      </div>
    );
  }

  return (
    <div style={{ padding: 20 }}>
      <CategoryEditModal
        open={editOpen}
        category={category}
        onClose={() => setEditOpen(false)}
        onSave={(next) => {
          setCategory(next);
          setEditOpen(false);
        }}
      />
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 16,
          marginBottom: 18,
        }}
      >
        <div>
          <div style={{ color: "var(--brand-primary, #2563EB)", fontSize: 13, marginBottom: 6 }}>
            Gestion produits / Catégories /{" "}
            <span style={{ color: "var(--brand-primary, #2563EB)" }}>Détails</span>
          </div>
          <h3 style={{ margin: 0, color: "#23140f" }}>Détails</h3>
        </div>

        <RowActionsMenu
          open={actionsMenuOpen}
          onOpenChange={setActionsMenuOpen}
          items={[
            { key: "delete", label: "Supprimer", icon: "trash", danger: true },
            {
              key: "toggle",
              label: category.statut === "Actif" ? "Inactif" : "Actif",
              icon: "refresh",
            },
            { key: "edit", label: "Modifier", icon: "edit" },
          ]}
          onAction={(key) => {
            if (key === "delete") {
              window.alert("Suppression catégorie (à brancher).");
            }
            if (key === "toggle") {
              setCategory((c) =>
                c
                  ? { ...c, statut: c.statut === "Actif" ? "Inactif" : "Actif" }
                  : c,
              );
            }
            if (key === "edit") {
              setEditOpen(true);
            }
          }}
        />
      </div>

      <div className="category-detail-card">
        <div className="category-detail-summary">
          <div className="category-detail-summary-item category-detail-summary-item--left">
            <span className="category-detail-summary-label">ID : </span>
            <span className="category-detail-summary-value">{category.id}</span>
          </div>
          <div className="category-detail-summary-item category-detail-summary-item--center">
            <span className="category-detail-summary-label">
              Nombre de pièces :
            </span>
            <span className="category-detail-summary-value">
              {category.nbProduits ?? "—"} pièces
            </span>
          </div>
          <div className="category-detail-summary-item category-detail-summary-item--right">
            <span className="category-detail-summary-label">Statut : </span>
            <StatusPill status={category.statut} />
          </div>
        </div>

        <div className="category-detail-line" />

        <div className="category-products-list">
          <div className="category-products-row category-products-row--header">
            <div>Produit</div>
            <div>Catégorie</div>
            <div>Actions</div>
          </div>
          {categoryProducts.length === 0 ? (
            <div className="category-products-row category-products-row--empty">
              Aucun produit trouvé pour cette catégorie.
            </div>
          ) : (
            categoryProducts.map((product) => (
              <div className="category-products-row" key={product.id}>
                <div>{product.name}</div>
                <div>{product.category}</div>
                <div>
                  <button
                    type="button"
                    className="category-product-edit-btn"
                    onClick={() =>
                      window.alert(`Modifier ${product.name} (à brancher).`)
                    }
                  >
                    Modifier le produit
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
