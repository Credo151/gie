import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import ExporterButton from "../../components/shared/ExporterButton";
import ImporterButton from "../../components/shared/ImporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import StatusPill from "../../components/ui/StatusPill";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import SurfaceModal from "../../components/ui/SurfaceModal";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import SuccessFeedbackModal from "../../components/ui/SuccessFeedbackModal";
import ListPageHeader from "../../components/ui/ListPageHeader";
import TablePagination from "../../components/ui/TablePagination";
import { SAMPLE_CATEGORIES } from "../../mocks/categoriesSample";
import "../../styles/produits.css";

function CategoryUpsertModal({ open, initial, parents, onClose, onSave }) {
  const [draft, setDraft] = useState(
    () =>
      initial || {
        id: String(Date.now()),
        ordre: String(parents.length + 1).padStart(3, "0"),
        nom: "",
        description: "",
        parent: "—",
        nbProduits: 0,
        statut: "Actif",
        sku: `SKU-${String(Math.floor(Math.random() * 900) + 100)}`,
        stock: "",
        uniteProduit: "",
      },
  );

  useEffect(() => {
    if (!open) return;
    setDraft(
      initial || {
        id: String(Date.now()),
        ordre: String(parents.length + 1).padStart(3, "0"),
        nom: "",
        description: "",
        parent: "—",
        nbProduits: 0,
        statut: "Actif",
        sku: `SKU-${String(Math.floor(Math.random() * 900) + 100)}`,
        stock: "",
        uniteProduit: "",
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial?.id]);

  if (!open) return null;

  return (
    <SurfaceModal open={open} onClose={onClose} ariaLabel="Nouvelle catégorie">
      <div className="products-modal-header">
        <h3 className="products-modal-title">
          {initial ? "Modifier la catégorie" : "Nouvelle Catégorie"}
        </h3>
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

          <label className="product-edit-field">
            <span>Stock</span>
            <input
              value={draft.stock}
              onChange={(e) =>
                setDraft((d) => ({ ...d, stock: e.target.value }))
              }
              placeholder="Quantité"
            />
          </label>

          <label className="product-edit-field">
            <span>Unité du produit</span>
            <input
              value={draft.uniteProduit}
              onChange={(e) =>
                setDraft((d) => ({ ...d, uniteProduit: e.target.value }))
              }
              placeholder="Sélectionner l’unité"
            />
          </label>

          <label className="product-edit-field product-edit-field--full">
            <span>Description</span>
            <textarea
              value={draft.description}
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
            onClick={() => onSave({ ...draft, parent: draft.parent || "—" })}
          >
            Enregistrer
          </button>
        </div>
      </div>
    </SurfaceModal>
  );
}

export default function Categories() {
  const navigate = useNavigate();
  const [items, setItems] = useState(SAMPLE_CATEGORIES);
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [page, setPage] = useState(1);

  const [upsertOpen, setUpsertOpen] = useState(false);
  const [upsertInitialId, setUpsertInitialId] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  const selected = useMemo(
    () => items.find((c) => c.id === selectedId) || null,
    [items, selectedId],
  );
  const upsertInitial = useMemo(
    () => items.find((c) => c.id === upsertInitialId) || null,
    [items, upsertInitialId],
  );

  const parents = useMemo(() => items.map((c) => c.nom), [items]);

  const perPage = 10;
  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  const pagedItems = useMemo(
    () => items.slice((page - 1) * perPage, page * perPage),
    [items, page],
  );

  const handleImport = (rows) => {
    if (!rows || !rows.length) return;
    const parsed = rows.map((r, idx) => ({
      id: r.id || `imp-${Date.now()}-${idx}`,
      ordre:
        r.ordre || r.Ordre || String(items.length + idx + 1).padStart(3, "0"),
      nom: r.nom || r["Nom de la catégorie"] || r.Nom || `Catégorie ${idx + 1}`,
      description: r.description || r.Description || "",
      parent: r.parent || r.Parent || "—",
      nbProduits: Number(
        r.nbProduits ||
          r["Nombre de produits"] ||
          r["Nombre de produits "] ||
          0,
      ),
      statut: r.statut || r.Statut || "Actif",
    }));
    setItems((s) => [...s, ...parsed]);
  };

  const openUpsertCreate = () => {
    setUpsertInitialId(null);
    setUpsertOpen(true);
    setMenuOpenId(null);
  };

  const openUpsertEdit = (c) => {
    setUpsertInitialId(c.id);
    setUpsertOpen(true);
    setMenuOpenId(null);
  };

  const openDelete = (c) => {
    setSelectedId(c.id);
    setDeleteOpen(true);
    setMenuOpenId(null);
  };

  const confirmDelete = () => {
    const id = selectedId;
    setItems((prev) => prev.filter((c) => c.id !== id));
    setDeleteOpen(false);
    setSelectedId(null);
    setSuccessOpen(true);
  };

  const saveUpsert = (draft) => {
    setItems((prev) => {
      const exists = prev.some((c) => c.id === draft.id);
      if (exists)
        return prev.map((c) => (c.id === draft.id ? { ...c, ...draft } : c));
      return [{ ...draft }, ...prev];
    });
    setUpsertOpen(false);
    setUpsertInitialId(null);
  };

  const toggleActive = (c) => {
    setItems((prev) =>
      prev.map((x) =>
        x.id === c.id
          ? { ...x, statut: x.statut === "Actif" ? "Inactif" : "Actif" }
          : x,
      ),
    );
    setMenuOpenId(null);
  };

  return (
    <div style={{ padding: 20 }}>
      <CategoryUpsertModal
        open={upsertOpen}
        initial={upsertInitial}
        parents={parents}
        onClose={() => setUpsertOpen(false)}
        onSave={saveUpsert}
      />
      <ConfirmDangerModal
        open={deleteOpen}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={confirmDelete}
        ariaLabel="Supprimer la catégorie"
        subjectType="categorie"
        message="Souhaitez-vous vraiment supprimer cette catégorie ? Cette action est irréversible."
      />
      <SuccessFeedbackModal
        open={successOpen}
        onClose={() => setSuccessOpen(false)}
        ariaLabel="Suppression réussie"
      />

      <ListPageHeader
        breadcrumb={
          <>
            Gestion produits /{" "}
            <span style={{ color: "var(--brand-primary, #2563EB)" }}>Catégories</span>
          </>
        }
        title="Catégories"
        actions={
          <>
            <ExporterButton
              data={items}
              filename="categories-export.csv"
              className="btn-outline"
            >
              Exporter
            </ExporterButton>
            <ImporterButton onImport={handleImport} className="btn-outline">
              Importer
            </ImporterButton>
            <button
              type="button"
              className="btn-primary"
              onClick={openUpsertCreate}
            >
              <PlusIcon />
              <span> Nouvelle catégorie </span>
            </button>
          </>
        }
      />

      <div
        style={{
          background: "#fff",
          borderRadius: 12,
          padding: 0,
          overflow: "hidden",
          border: "1px solid rgba(0,0,0,0.04)",
        }}
      >
        <table className="products-table categories-table">
          <colgroup>
            <col style={{ width: 90 }} />
            <col style={{ width: 240 }} />
            <col />
            <col style={{ width: 220 }} />
            <col style={{ width: 170 }} />
            <col style={{ width: 110 }} />
            <col style={{ width: 86 }} />
          </colgroup>
          <thead>
            <tr className="categories-thead">
              <th>Ordre</th>
              <th>Nom de la catégorie</th>
              <th>Description</th>
              <th>Parent (si sous-catégorie)</th>
              <th>Nombre de produits</th>
              <th>Statut</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {pagedItems.map((c) => (
              <tr
                key={c.id}
                className="categories-row categories-row--clickable"
                role="button"
                tabIndex={0}
                onClick={() => navigate(`/admin/gestion-produits/categories/${c.id}`)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ")
                    navigate(`/admin/gestion-produits/categories/${c.id}`);
                }}
              >
                <td>{c.ordre}</td>
                <td className="categories-col-nom">{c.nom}</td>
                <td className="categories-col-desc">{c.description}</td>
                <td className="categories-col-parent">{c.parent}</td>
                <td>{c.nbProduits}</td>
                <td className="categories-col-statut">
                  <StatusPill status={c.statut} />
                </td>
                <td className="categories-col-actions">
                  <div
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <RowActionsMenu
                      open={menuOpenId === c.id}
                      onOpenChange={(v) => setMenuOpenId(v ? c.id : null)}
                      items={[
                        { key: "edit", label: "Modifier", icon: "edit" },
                        {
                          key: "delete",
                          label: "Supprimer",
                          icon: "trash",
                          danger: true,
                        },
                        { key: "view", label: "Voir détails", icon: "eye" },
                        {
                          key: c.statut === "Actif" ? "deactivate" : "activate",
                          label:
                            c.statut === "Actif" ? "Désactiver" : "Activer",
                          icon: "ban",
                        },
                      ]}
                      onAction={(action) => {
                        if (action === "view")
                          navigate(`/admin/gestion-produits/categories/${c.id}`);
                        else if (action === "edit") openUpsertEdit(c);
                        else if (action === "delete") openDelete(c);
                        else if (
                          action === "deactivate" ||
                          action === "activate"
                        )
                          toggleActive(c);
                      }}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={items.length}
          perPage={perPage}
          onPageChange={(nextPage) =>
            setPage(Math.min(Math.max(1, nextPage), pageCount))
          }
        />
      </div>
    </div>
  );
}
