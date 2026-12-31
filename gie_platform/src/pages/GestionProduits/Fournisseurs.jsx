import React, { useEffect, useMemo, useState } from "react";
import PlusIcon from "../../components/icons/PlusIcon";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import SurfaceModal from "../../components/ui/SurfaceModal";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import SuccessFeedbackModal from "../../components/ui/SuccessFeedbackModal";
import ListPageHeader from "../../components/ui/ListPageHeader";
import TablePagination from "../../components/ui/TablePagination";
import LoadingState from "../../components/ui/LoadingState";
import ListEmptyState from "../../components/ui/ListEmptyState";
import {
  createFournisseur,
  deleteFournisseur,
  listFournisseurs,
  updateFournisseur,
} from "../../services/fournisseursService";
import "../../styles/produits.css";

const EMPTY = {
  nom: "",
  email: "",
  telephone: "",
  adresse: "",
  ville: "",
  pays: "",
  nif: "",
  notes: "",
};

function FournisseurModal({ open, initial, saving, error, onClose, onSave }) {
  const [draft, setDraft] = useState(EMPTY);

  useEffect(() => {
    if (!open) return;
    setDraft(
      initial
        ? {
            nom: initial.nom || "",
            email: initial.email || "",
            telephone: initial.telephone || "",
            adresse: initial.adresse || "",
            ville: initial.ville || "",
            pays: initial.pays || "",
            nif: initial.nif || "",
            notes: initial.notes || "",
          }
        : EMPTY,
    );
  }, [open, initial]);

  if (!open) return null;

  const set = (key) => (event) =>
    setDraft((prev) => ({ ...prev, [key]: event.target.value }));

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      ariaLabel={initial ? "Modifier le fournisseur" : "Nouveau fournisseur"}
    >
      <div className="products-modal-header">
        <h3 className="products-modal-title">
          {initial ? "Modifier le fournisseur" : "Nouveau fournisseur"}
        </h3>
        <button type="button" className="products-modal-close" onClick={onClose} aria-label="Fermer">
          ✕
        </button>
      </div>
      <div className="product-edit-form">
        <div className="product-edit-fields">
          {[
            ["nom", "Nom"],
            ["email", "E-mail"],
            ["telephone", "Téléphone"],
            ["adresse", "Adresse"],
            ["ville", "Ville"],
            ["pays", "Pays"],
            ["nif", "NIF"],
          ].map(([key, label]) => (
            <label key={key} className="product-edit-field product-edit-field--full">
              <span>{label}</span>
              <input value={draft[key]} onChange={set(key)} />
            </label>
          ))}
          <label className="product-edit-field product-edit-field--full">
            <span>Notes</span>
            <textarea value={draft.notes} onChange={set("notes")} rows={3} />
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
            onClick={() => onSave(draft)}
          >
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </div>
    </SurfaceModal>
  );
}

export default function Fournisseurs() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [upsertOpen, setUpsertOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [deleteId, setDeleteId] = useState(null);
  const [successOpen, setSuccessOpen] = useState(false);
  const [recherche, setRecherche] = useState("");

  const charger = async () => {
    setError("");
    try {
      setItems(await listFournisseurs());
    } catch (err) {
      setItems([]);
      setError(err.message || "Impossible de charger les fournisseurs");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    charger();
  }, []);

  const filtered = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return items;
    return items.filter((row) =>
      [row.nom, row.email, row.telephone, row.ville, row.pays, row.nif]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [items, recherche]);

  const perPage = 10;
  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const paged = filtered.slice((page - 1) * perPage, page * perPage);
  const selected = items.find((row) => row.id === deleteId) || null;

  const save = async (draft) => {
    setSaving(true);
    setFormError("");
    try {
      if (editing) await updateFournisseur(editing.id, draft);
      else await createFournisseur(draft);
      setUpsertOpen(false);
      setEditing(null);
      await charger();
    } catch (err) {
      setFormError(err.message || "Enregistrement impossible");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState label="Chargement des fournisseurs…" />;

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

      <FournisseurModal
        open={upsertOpen}
        initial={editing}
        saving={saving}
        error={formError}
        onClose={() => {
          setUpsertOpen(false);
          setEditing(null);
          setFormError("");
        }}
        onSave={save}
      />
      <ConfirmDangerModal
        open={deleteId != null}
        onCancel={() => setDeleteId(null)}
        onConfirm={async () => {
          const id = deleteId;
          setDeleteId(null);
          try {
            await deleteFournisseur(id);
            await charger();
            setSuccessOpen(true);
          } catch (err) {
            setError(err.message || "Suppression impossible");
          }
        }}
        ariaLabel="Supprimer le fournisseur"
        subjectType="fournisseur"
        message={
          selected
            ? `Supprimer ${selected.nom} ? Cette action est irréversible.`
            : "Cette action est irréversible."
        }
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
            <span style={{ color: "var(--brand-primary, #2563EB)" }}>Fournisseurs</span>
          </>
        }
        title="Fournisseurs"
        actions={
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              setEditing(null);
              setUpsertOpen(true);
            }}
          >
            <PlusIcon />
            <span> Nouveau fournisseur </span>
          </button>
        }
      />

      <div className="rh-list-filters" style={{ marginBottom: 16 }}>
        <label className="rh-list-filter rh-list-filter--search">
          <span>Recherche</span>
          <input
            type="search"
            value={recherche}
            onChange={(event) => {
              setRecherche(event.target.value);
              setPage(1);
            }}
            placeholder="Nom, e-mail, téléphone…"
          />
        </label>
      </div>

      <div className={`gp-list-card ${paged.length === 0 ? "gp-list-card--empty" : ""}`}>
        <table className="products-table">
          <thead>
            <tr>
              <th>Nom</th>
              <th>E-mail</th>
              <th>Téléphone</th>
              <th>Ville</th>
              <th>Pays</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paged.map((row) => (
              <tr key={row.id}>
                <td>{row.nom}</td>
                <td>{row.email || "—"}</td>
                <td>{row.telephone || "—"}</td>
                <td>{row.ville || "—"}</td>
                <td>{row.pays || "—"}</td>
                <td>
                  <RowActionsMenu
                    open={menuOpenId === row.id}
                    onOpenChange={(open) => setMenuOpenId(open ? row.id : null)}
                    items={[
                      { key: "edit", label: "Modifier", icon: "edit" },
                      { key: "delete", label: "Supprimer", icon: "trash", danger: true },
                    ]}
                    onAction={(action) => {
                      if (action === "edit") {
                        setEditing(row);
                        setUpsertOpen(true);
                      } else if (action === "delete") {
                        setDeleteId(row.id);
                      }
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {paged.length === 0 ? (
          <ListEmptyState
            icon="users"
            filtered={items.length > 0}
            onResetFilters={() => setRecherche("")}
            title="Aucun fournisseur enregistré"
            hint="Ajoutez un fournisseur : il sera visible par tout le groupe."
          />
        ) : (
          <TablePagination
            page={page}
            pageCount={pageCount}
            totalItems={filtered.length}
            perPage={perPage}
            onPageChange={setPage}
          />
        )}
      </div>
    </div>
  );
}
