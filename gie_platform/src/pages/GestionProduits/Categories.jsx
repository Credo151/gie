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
import LoadingState from "../../components/ui/LoadingState";
import ListEmptyState from "../../components/ui/ListEmptyState";
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from "../../services/produitsService";
import "../../styles/produits.css";

const EMPTY_CATEGORY = {
  nom: "",
  description: "",
  parentId: "",
  statut: "Actif",
};

function CategoryUpsertModal({ open, initial, parents, saving, error, onClose, onSave }) {
  const [draft, setDraft] = useState(EMPTY_CATEGORY);

  useEffect(() => {
    if (!open) return;
    setDraft(
      initial
        ? {
            nom: initial.nom || "",
            description: initial.description || "",
            parentId: initial.parentId ? String(initial.parentId) : "",
            statut: initial.statut || "Actif",
          }
        : EMPTY_CATEGORY,
    );
  }, [open, initial]);

  if (!open) return null;

  const blockedParentIds = new Set();
  if (initial?.id) {
    const walk = (id) => {
      for (const category of parents) {
        if (String(category.parentId) === String(id) && !blockedParentIds.has(category.id)) {
          blockedParentIds.add(category.id);
          walk(category.id);
        }
      }
    };
    walk(initial.id);
  }
  const parentOptions = parents.filter(
    (category) => category.id !== initial?.id && !blockedParentIds.has(category.id),
  );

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
        </div>

        <div className="product-edit-fields">
          <label className="product-edit-field product-edit-field--full">
            <span>Nom de la catégorie</span>
            <input
              value={draft.nom}
              onChange={(e) => setDraft((d) => ({ ...d, nom: e.target.value }))}
              placeholder="Nom de la catégorie"
            />
          </label>

          <label className="product-edit-field product-edit-field--full">
            <span>Catégorie parente</span>
            <select
              value={draft.parentId}
              onChange={(e) =>
                setDraft((d) => ({ ...d, parentId: e.target.value }))
              }
            >
              <option value="">Aucune</option>
              {parentOptions.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.nom}
                </option>
              ))}
            </select>
          </label>

          <label className="product-edit-field product-edit-field--full">
            <span>Description</span>
            <textarea
              value={draft.description}
              onChange={(e) =>
                setDraft((d) => ({ ...d, description: e.target.value }))
              }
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
          <button
            type="button"
            className="product-delete-btn product-delete-btn--cancel"
            onClick={onClose}
            disabled={saving}
          >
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

export default function Categories() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [page, setPage] = useState(1);

  const [upsertOpen, setUpsertOpen] = useState(false);
  const [upsertInitialId, setUpsertInitialId] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  const charger = async () => {
    setLoading(true);
    setError("");
    try {
      setItems(await listCategories());
    } catch (err) {
      setItems([]);
      setError(err.message || "Impossible de charger les catégories");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    charger();
  }, []);

  const selected = useMemo(
    () => items.find((c) => c.id === selectedId) || null,
    [items, selectedId],
  );
  const upsertInitial = useMemo(
    () => items.find((c) => c.id === upsertInitialId) || null,
    [items, upsertInitialId],
  );

  const parents = items;

  const perPage = 10;
  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  const pagedItems = useMemo(
    () => items.slice((page - 1) * perPage, page * perPage),
    [items, page],
  );

  const handleImport = async (rows) => {
    if (!rows || !rows.length) return;
    const parsed = rows
      .map((row) => ({
        nom: String(row.nom || row["Nom de la catégorie"] || row.Nom || "").trim(),
        description: String(row.description || row.Description || "").trim(),
        parentName: String(row.parent || row.Parent || row["Parent (si sous-catégorie)"] || "").trim(),
        statut: row.statut || row.Statut || "Actif",
      }))
      .filter((row) => row.nom && row.nom !== "—");
    if (!parsed.length) return;
    setError("");
    try {
      const created = [];
      for (const row of parsed) {
        created.push({
          category: await createCategory({
            nom: row.nom,
            description: row.description,
            statut: row.statut,
          }),
          parentName: row.parentName && row.parentName !== "—" ? row.parentName : "",
        });
      }
      const fresh = await listCategories();
      for (const item of created) {
        if (!item.parentName) continue;
        const parent = fresh.find(
          (category) => category.nom.toLowerCase() === item.parentName.toLowerCase(),
        );
        if (parent && parent.id !== item.category.id) {
          await updateCategory(item.category.id, { parentId: parent.id });
        }
      }
      await charger();
      setPage(1);
    } catch (err) {
      setError(err.message || "Import impossible");
      await charger();
    }
  };

  const openUpsertCreate = () => {
    setUpsertInitialId(null);
    setFormError("");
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

  const confirmDelete = async () => {
    const id = selectedId;
    setDeleteOpen(false);
    setSelectedId(null);
    setError("");
    try {
      await deleteCategory(id);
      await charger();
      setSuccessOpen(true);
    } catch (err) {
      setError(err.message || "Suppression impossible");
    }
  };

  const saveUpsert = async (draft) => {
    setSaving(true);
    setFormError("");
    try {
      if (upsertInitialId) await updateCategory(upsertInitialId, draft);
      else await createCategory(draft);
      setUpsertOpen(false);
      setUpsertInitialId(null);
      await charger();
    } catch (err) {
      setFormError(err.message || "Enregistrement impossible");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (category) => {
    setMenuOpenId(null);
    setError("");
    try {
      await updateCategory(category.id, {
        statut: category.statut === "Actif" ? "Inactif" : "Actif",
      });
      await charger();
    } catch (err) {
      setError(err.message || "Mise à jour impossible");
    }
  };

  if (loading && !items.length) {
    return <LoadingState label="Chargement des catégories…" />;
  }

  return (
    <div className="gp-page">
      {error ? (
        <p
          role="alert"
          className="mb-3 rounded-[10px] border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700"
        >
          {error}
        </p>
      ) : null}
      <CategoryUpsertModal
        open={upsertOpen}
        initial={upsertInitial}
        parents={parents}
        saving={saving}
        error={formError}
        onClose={() => {
          setUpsertOpen(false);
          setFormError("");
        }}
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

      <div className={`gp-list-card ${pagedItems.length === 0 ? "gp-list-card--empty" : ""}`}>
        <table className="products-table categories-table">
          <colgroup>
            <col style={{ width: "8%" }} />
            <col style={{ width: "18%" }} />
            <col style={{ width: "24%" }} />
            <col style={{ width: "18%" }} />
            <col style={{ width: "14%" }} />
            <col style={{ width: "10%" }} />
            <col style={{ width: "8%" }} />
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
        {pagedItems.length === 0 ? (
          <ListEmptyState
            icon="tag"
            title="Aucune catégorie"
            hint="Créez une catégorie pour classer les produits."
          />
        ) : (
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={items.length}
          perPage={perPage}
          onPageChange={(nextPage) =>
            setPage(Math.min(Math.max(1, nextPage), pageCount))
          }
        />
        )}
      </div>
    </div>
  );
}
