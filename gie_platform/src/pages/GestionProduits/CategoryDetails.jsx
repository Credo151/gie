import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import SurfaceModal from "../../components/ui/SurfaceModal";
import StatusPill from "../../components/ui/StatusPill";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import LoadingState from "../../components/ui/LoadingState";
import {
  deleteCategory,
  getCategory,
  listCategories,
  listProduits,
  updateCategory,
} from "../../services/produitsService";
import "../../styles/produits.css";

function CategoryEditModal({ open, category, parents, saving, error, onClose, onSave }) {
  const [draft, setDraft] = useState(null);

  useEffect(() => {
    if (!open || !category) return;
    setDraft({
      nom: category.nom || "",
      description: category.description || "",
      parentId: category.parentId ? String(category.parentId) : "",
      statut: category.statut || "Actif",
    });
  }, [open, category]);

  if (!open || !draft) return null;

  const blockedParentIds = new Set();
  const walk = (id) => {
    for (const item of parents) {
      if (String(item.parentId) === String(id) && !blockedParentIds.has(item.id)) {
        blockedParentIds.add(item.id);
        walk(item.id);
      }
    }
  };
  walk(category.id);
  const parentOptions = parents.filter(
    (item) => item.id !== category.id && !blockedParentIds.has(item.id),
  );

  return (
    <SurfaceModal open={open} onClose={onClose} ariaLabel="Modifier la catégorie">
      <div className="products-modal-header">
        <h3 className="products-modal-title">Modifier la catégorie</h3>
        <button type="button" className="products-modal-close" onClick={onClose} aria-label="Fermer">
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
                setDraft((current) => ({
                  ...current,
                  statut: current.statut === "Actif" ? "Inactif" : "Actif",
                }))
              }
              aria-pressed={draft.statut === "Actif"}
            >
              <span className="product-edit-toggle-knob" aria-hidden />
            </button>
          </div>
        </div>

        <div className="product-edit-fields">
          <label className="product-edit-field product-edit-field--full">
            <span>Nom de la catégorie</span>
            <input
              value={draft.nom}
              onChange={(e) => setDraft((current) => ({ ...current, nom: e.target.value }))}
              placeholder="Nom de la catégorie"
            />
          </label>
          <label className="product-edit-field product-edit-field--full">
            <span>Catégorie parente</span>
            <select
              value={draft.parentId}
              onChange={(e) => setDraft((current) => ({ ...current, parentId: e.target.value }))}
            >
              <option value="">Aucune</option>
              {parentOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nom}
                </option>
              ))}
            </select>
          </label>
          <label className="product-edit-field product-edit-field--full">
            <span>Description</span>
            <textarea
              value={draft.description}
              onChange={(e) => setDraft((current) => ({ ...current, description: e.target.value }))}
              rows={4}
              placeholder="Description de la catégorie"
            />
          </label>
        </div>

        {error ? (
          <p role="alert" style={{ margin: "8px 0 0", color: "#dc2626", fontSize: 13 }}>
            {error}
          </p>
        ) : null}

        <div className="product-edit-footer">
          <button type="button" className="product-delete-btn product-delete-btn--cancel" onClick={onClose}>
            Annuler
          </button>
          <button
            type="button"
            className="product-edit-save-btn"
            disabled={saving || !draft.nom.trim()}
            onClick={() =>
              onSave({
                nom: draft.nom.trim(),
                description: draft.description.trim(),
                statut: draft.statut,
                parentId: draft.parentId ? Number(draft.parentId) : null,
              })
            }
          >
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </div>
    </SurfaceModal>
  );
}

export default function CategoryDetails() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [category, setCategory] = useState(null);
  const [parents, setParents] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const charger = async () => {
    setLoading(true);
    setError("");
    try {
      const [found, allCategories, allProducts] = await Promise.all([
        getCategory(id),
        listCategories(),
        listProduits(),
      ]);
      if (!found) {
        setMissing(true);
        setCategory(null);
        return;
      }
      setMissing(false);
      setCategory(found);
      setParents(allCategories);
      setProducts(allProducts);
    } catch (err) {
      setError(err.message || "Impossible de charger la catégorie");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    charger();
  }, [id]);

  const categoryProducts = useMemo(
    () =>
      products.filter(
        (product) =>
          product.category &&
          product.category.toLowerCase() === String(category?.nom || "").toLowerCase(),
      ),
    [products, category?.nom],
  );

  const saveEdit = async (payload) => {
    setSaving(true);
    setFormError("");
    try {
      const updated = await updateCategory(id, payload);
      setCategory(updated);
      setEditOpen(false);
      const allProducts = await listProduits();
      setProducts(allProducts);
    } catch (err) {
      setFormError(err.message || "Enregistrement impossible");
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async () => {
    if (!category) return;
    setError("");
    try {
      const updated = await updateCategory(category.id, {
        statut: category.statut === "Actif" ? "Inactif" : "Actif",
      });
      setCategory(updated);
    } catch (err) {
      setError(err.message || "Mise à jour impossible");
    }
  };

  const confirmDelete = async () => {
    setDeleteOpen(false);
    try {
      await deleteCategory(id);
      navigate("/admin/gestion-produits/categories");
    } catch (err) {
      setError(err.message || "Suppression impossible");
    }
  };

  if (loading && !category) {
    return <LoadingState label="Chargement de la catégorie…" />;
  }

  if (missing || !category) {
    return (
      <div style={{ padding: 20 }}>
        <div style={{ color: "var(--brand-primary, #2563EB)", fontSize: 13, marginBottom: 6 }}>
          Gestion produits /{" "}
          <span style={{ color: "var(--brand-primary, #2563EB)" }}>Catégories</span> / Détails
        </div>
        <h3 style={{ margin: 0, color: "#23140f" }}>Détails</h3>
        <p style={{ marginTop: 12, color: "var(--brand-primary, #2563EB)" }}>
          {error || "Catégorie introuvable."}{" "}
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
        parents={parents}
        saving={saving}
        error={formError}
        onClose={() => {
          setEditOpen(false);
          setFormError("");
        }}
        onSave={saveEdit}
      />
      <ConfirmDangerModal
        open={deleteOpen}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={confirmDelete}
        ariaLabel="Supprimer la catégorie"
        subjectType="categorie"
        message="Souhaitez-vous vraiment supprimer cette catégorie ? Cette action est irréversible."
      />
      {error ? (
        <p
          role="alert"
          className="mb-3 rounded-[10px] border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700"
        >
          {error}
        </p>
      ) : null}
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
          <h3 style={{ margin: 0, color: "#23140f" }}>{category.nom}</h3>
          <p style={{ margin: "6px 0 0", color: "#64748b", fontSize: 14 }}>
            Parent : {category.parent || "—"}
            {category.description ? ` · ${category.description}` : ""}
          </p>
        </div>

        <RowActionsMenu
          open={actionsMenuOpen}
          onOpenChange={setActionsMenuOpen}
          items={[
            { key: "delete", label: "Supprimer", icon: "trash", danger: true },
            {
              key: "toggle",
              label: category.statut === "Actif" ? "Désactiver" : "Activer",
              icon: "refresh",
            },
            { key: "edit", label: "Modifier", icon: "edit" },
          ]}
          onAction={(key) => {
            if (key === "delete") setDeleteOpen(true);
            if (key === "toggle") toggleStatus();
            if (key === "edit") setEditOpen(true);
          }}
        />
      </div>

      <div className="category-detail-card">
        <div className="category-detail-summary">
          <div className="category-detail-summary-item category-detail-summary-item--left">
            <span className="category-detail-summary-label">ID : </span>
            <span className="category-detail-summary-value">{category.ordre || category.id}</span>
          </div>
          <div className="category-detail-summary-item category-detail-summary-item--center">
            <span className="category-detail-summary-label">Nombre de pièces : </span>
            <span className="category-detail-summary-value">{category.nbProduits ?? 0} pièces</span>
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
                    onClick={() => navigate("/admin/gestion-produits/produits")}
                  >
                    Voir les produits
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
