import React, { useEffect, useMemo, useState } from "react";
import ExporterButton from "../../components/shared/ExporterButton";
import ImporterButton from "../../components/shared/ImporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import ListPageHeader from "../../components/ui/ListPageHeader";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import StatusPill from "../../components/ui/StatusPill";
import TablePagination from "../../components/ui/TablePagination";
import SurfaceModal from "../../components/ui/SurfaceModal";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import LoadingState from "../../components/ui/LoadingState";
import ListEmptyState from "../../components/ui/ListEmptyState";
import {
  assignLooseStock,
  createWarehouse,
  deleteWarehouse,
  listWarehouseStock,
  listWarehouses,
  setWarehouseStock,
  updateWarehouse,
} from "../../services/produitsService";
import "../../styles/produits.css";

const ENTREPOT_STATUS_TONE = {
  Actif: "active",
  Désactivé: "disabled",
};

const EMPTY_WAREHOUSE = {
  nom: "",
  type: "Physique",
  localisation: "",
  capacite: "",
  responsable: "",
  statut: "Actif",
};

function WarehouseUpsertModal({ open, initial, saving, error, onClose, onSave }) {
  const [draft, setDraft] = useState(EMPTY_WAREHOUSE);

  useEffect(() => {
    if (!open) return;
    setDraft(
      initial
        ? {
            nom: initial.nom || "",
            type: initial.type || "Physique",
            localisation: initial.localisation || "",
            capacite: initial.capacite || "",
            responsable: initial.responsable || "",
            statut: initial.statut === "Désactivé" ? "Désactivé" : "Actif",
          }
        : EMPTY_WAREHOUSE,
    );
  }, [open, initial]);

  if (!open) return null;

  return (
    <SurfaceModal open={open} onClose={onClose} ariaLabel="Entrepôt">
      <div className="products-modal-header">
        <h3 className="products-modal-title">
          {initial ? "Modifier l'entrepôt" : "Nouvel entrepôt"}
        </h3>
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
                  statut: current.statut === "Actif" ? "Désactivé" : "Actif",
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
            <span>Nom de l'entrepôt</span>
            <input
              value={draft.nom}
              onChange={(e) => setDraft((current) => ({ ...current, nom: e.target.value }))}
              placeholder="Ex. Entrepôt Cotonou"
            />
          </label>
          <label className="product-edit-field">
            <span>Type</span>
            <select
              value={draft.type}
              onChange={(e) => setDraft((current) => ({ ...current, type: e.target.value }))}
            >
              <option value="Physique">Physique</option>
              <option value="Virtuel">Virtuel</option>
            </select>
          </label>
          <label className="product-edit-field">
            <span>Capacité</span>
            <input
              value={draft.capacite}
              onChange={(e) => setDraft((current) => ({ ...current, capacite: e.target.value }))}
              placeholder="Ex. 2 000 m²"
            />
          </label>
          <label className="product-edit-field product-edit-field--full">
            <span>Localisation</span>
            <input
              value={draft.localisation}
              onChange={(e) => setDraft((current) => ({ ...current, localisation: e.target.value }))}
              placeholder="Ville, pays"
            />
          </label>
          <label className="product-edit-field product-edit-field--full">
            <span>Responsable</span>
            <input
              value={draft.responsable}
              onChange={(e) => setDraft((current) => ({ ...current, responsable: e.target.value }))}
              placeholder="Nom du responsable"
            />
          </label>
        </div>
        {error ? (
          <p role="alert" style={{ margin: "8px 0 0", color: "#dc2626", fontSize: 13 }}>
            {error}
          </p>
        ) : null}
        <div className="product-edit-footer">
          <button type="button" className="product-delete-btn product-delete-btn--cancel" onClick={onClose} disabled={saving}>
            Annuler
          </button>
          <button
            type="button"
            className="product-edit-save-btn"
            disabled={saving || !draft.nom.trim()}
            onClick={() =>
              onSave({
                nom: draft.nom.trim(),
                type: draft.type,
                localisation: draft.localisation.trim(),
                capacite: draft.capacite.trim(),
                responsable: draft.responsable.trim(),
                statut: draft.statut,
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

function WarehouseStockModal({ open, warehouse, onClose, onChanged }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [saving, setSaving] = useState(false);

  const charger = async () => {
    if (!warehouse?.id) return;
    setLoading(true);
    setError("");
    try {
      setRows(await listWarehouseStock(warehouse.id));
    } catch (err) {
      setRows([]);
      setError(err.message || "Impossible de charger le stock");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setProductId("");
    setQuantity("");
    charger();
  }, [open, warehouse?.id]);

  if (!open || !warehouse) return null;

  const held = rows.filter((row) => row.quantite > 0);
  const selected = rows.find((row) => String(row.id) === String(productId));
  const disabled = warehouse.statut === "Désactivé";

  const saveQuantity = async () => {
    if (!selected) return;
    setSaving(true);
    setError("");
    try {
      const next = await setWarehouseStock(warehouse.id, {
        productId: selected.id,
        quantity: Math.max(0, Math.floor(Number(quantity) || 0)),
      });
      setRows(next);
      setQuantity("");
      onChanged();
    } catch (err) {
      setError(err.message || "Mise à jour du stock impossible");
    } finally {
      setSaving(false);
    }
  };

  const rattacher = async (row) => {
    setSaving(true);
    setError("");
    try {
      const next = await assignLooseStock(warehouse.id, row.id);
      setRows(next);
      onChanged();
    } catch (err) {
      setError(err.message || "Rattachement impossible");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SurfaceModal open={open} onClose={onClose} ariaLabel="Stock de l'entrepôt">
      <div className="products-modal-header">
        <h3 className="products-modal-title">{warehouse.nom}</h3>
        <button type="button" className="products-modal-close" onClick={onClose} aria-label="Fermer">
          ✕
        </button>
      </div>
      <div className="product-edit-form">
        <p style={{ margin: "0 0 12px", color: "#64748b", fontSize: 13 }}>
          {warehouse.type} · {warehouse.localisation || "Localisation non renseignée"}
          {warehouse.responsable ? ` · ${warehouse.responsable}` : ""}
        </p>
        <p style={{ margin: "0 0 14px", color: "#334155", fontSize: 13 }}>
          {warehouse.quantite} pièces · {warehouse.nbReferences} produit{warehouse.nbReferences > 1 ? "s" : ""}.
          Une quantité saisie ici prend d'abord le stock qui n'est encore dans aucun entrepôt.
        </p>
        {loading ? <p>Chargement du stock…</p> : null}
        {!loading && held.length === 0 ? (
          <p style={{ color: "#64748b", fontSize: 14 }}>Aucun produit n'est encore stocké ici.</p>
        ) : null}
        {held.length > 0 ? (
          <div className="category-products-list" style={{ marginBottom: 16 }}>
            <div className="category-products-row category-products-row--header">
              <div>Produit</div>
              <div>Quantité ici</div>
              <div>Hors entrepôt</div>
            </div>
            {held.map((row) => (
              <div className="category-products-row" key={row.id}>
                <div>{row.nom}</div>
                <div>{row.quantite}</div>
                <div>
                  {row.horsEntrepot > 0 ? (
                    <button
                      type="button"
                      className="category-product-edit-btn"
                      disabled={disabled || saving}
                      onClick={() => rattacher(row)}
                    >
                      Rattacher {row.horsEntrepot}
                    </button>
                  ) : (
                    "—"
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : null}
        <div className="product-edit-fields">
          <label className="product-edit-field">
            <span>Produit</span>
            <select
              value={productId}
              disabled={disabled}
              onChange={(e) => {
                const nextId = e.target.value;
                setProductId(nextId);
                const row = rows.find((item) => String(item.id) === nextId);
                setQuantity(row ? String(row.quantite) : "");
              }}
            >
              <option value="">Choisir un produit</option>
              {rows.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.nom}
                  {row.sku ? ` · ${row.sku}` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="product-edit-field">
            <span>Quantité dans cet entrepôt</span>
            <input
              type="number"
              min="0"
              inputMode="numeric"
              value={quantity}
              disabled={disabled || !productId}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </label>
        </div>
        {selected?.horsEntrepot > 0 ? (
          <p style={{ margin: "8px 0 0", color: "#64748b", fontSize: 13 }}>
            {selected.horsEntrepot} pièce{selected.horsEntrepot > 1 ? "s" : ""} de ce produit ne sont
            encore dans aucun entrepôt.{" "}
            <button type="button" className="btn-outline" disabled={disabled || saving} onClick={() => rattacher(selected)}>
              Les rattacher ici
            </button>
          </p>
        ) : null}
        {error ? (
          <p role="alert" style={{ margin: "8px 0 0", color: "#dc2626", fontSize: 13 }}>
            {error}
          </p>
        ) : null}
        <div className="product-edit-footer">
          <button type="button" className="product-delete-btn product-delete-btn--cancel" onClick={onClose}>
            Fermer
          </button>
          <button
            type="button"
            className="product-edit-save-btn"
            disabled={disabled || saving || !productId}
            onClick={saveQuantity}
          >
            {saving ? "Enregistrement…" : "Enregistrer la quantité"}
          </button>
        </div>
      </div>
    </SurfaceModal>
  );
}

export default function Entrepots() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  const perPage = 10;
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [upsertOpen, setUpsertOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [stockWarehouse, setStockWarehouse] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const charger = async () => {
    setLoading(true);
    setError("");
    try {
      setItems(await listWarehouses());
    } catch (err) {
      setItems([]);
      setError(err.message || "Impossible de charger les entrepôts");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    charger();
  }, []);

  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return items.slice(start, start + perPage);
  }, [items, page]);

  const saveUpsert = async (draft) => {
    setSaving(true);
    setFormError("");
    try {
      if (editing) await updateWarehouse(editing.id, draft);
      else await createWarehouse(draft);
      setUpsertOpen(false);
      setEditing(null);
      await charger();
    } catch (err) {
      setFormError(err.message || "Enregistrement impossible");
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (row) => {
    setMenuOpenId(null);
    setError("");
    try {
      await updateWarehouse(row.id, {
        statut: row.statut === "Désactivé" ? "Actif" : "Désactivé",
      });
      await charger();
    } catch (err) {
      setError(err.message || "Mise à jour impossible");
    }
  };

  const confirmDelete = async () => {
    const id = deleteTarget?.id;
    setDeleteTarget(null);
    if (!id) return;
    setError("");
    try {
      await deleteWarehouse(id);
      await charger();
    } catch (err) {
      setError(err.message || "Suppression impossible");
    }
  };

  const handleImport = async (rows) => {
    if (!rows?.length) return;
    setError("");
    try {
      for (const row of rows) {
        const nom = String(row.nom || row["L'entrepôt"] || row.entrepot || "").trim();
        if (!nom) continue;
        const statutRaw = row.statut || row.Statut || "Actif";
        await createWarehouse({
          nom,
          type: row.type || row.Type || "Physique",
          localisation: row.localisation || row.Localisation || "",
          capacite: row.capacite || row.Capacité || row.superficie || "",
          responsable: row.responsable || row.Responsable || "",
          statut: statutRaw === "Désactivé" || statutRaw === "Inactif" ? "Désactivé" : "Actif",
        });
      }
      await charger();
      setPage(1);
    } catch (err) {
      setError(err.message || "Import impossible");
      await charger();
    }
  };

  if (loading && !items.length) {
    return <LoadingState label="Chargement des entrepôts…" />;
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
      <WarehouseUpsertModal
        open={upsertOpen}
        initial={editing}
        saving={saving}
        error={formError}
        onClose={() => {
          setUpsertOpen(false);
          setEditing(null);
          setFormError("");
        }}
        onSave={saveUpsert}
      />
      <WarehouseStockModal
        open={Boolean(stockWarehouse)}
        warehouse={stockWarehouse}
        onClose={() => setStockWarehouse(null)}
        onChanged={charger}
      />
      <ConfirmDangerModal
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        ariaLabel="Supprimer l'entrepôt"
        subjectType="entrepot"
        message="Souhaitez-vous vraiment supprimer cet entrepôt ? Cette action est irréversible."
      />
      <ListPageHeader
        breadcrumb={
          <>
            Gestion produits / <span style={{ color: "var(--brand-primary, #2563EB)" }}>Entrepôts</span>
          </>
        }
        title="Liste des entrepôts"
        actions={
          <>
            <ExporterButton data={items} filename="entrepots-export.csv" className="btn-outline">
              Exporter
            </ExporterButton>
            <ImporterButton onImport={handleImport} className="btn-outline">
              Importer
            </ImporterButton>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setEditing(null);
                setFormError("");
                setUpsertOpen(true);
              }}
            >
              <PlusIcon />
              <span> Nouvel entrepôt </span>
            </button>
          </>
        }
      />

      <div className={`gp-list-card ${paginated.length === 0 ? "gp-list-card--empty" : ""}`}>
        <table className="products-table categories-table entrepots-table">
          <colgroup>
            <col style={{ width: "22%" }} />
            <col style={{ width: "11%" }} />
            <col style={{ width: "20%" }} />
            <col style={{ width: "12%" }} />
            <col style={{ width: "15%" }} />
            <col style={{ width: "12%" }} />
            <col style={{ width: "8%" }} />
          </colgroup>
          <thead>
            <tr className="categories-thead">
              <th>L'entrepôt</th>
              <th>Type</th>
              <th>Localisation</th>
              <th>Capacité</th>
              <th>Responsable</th>
              <th>Statut</th>
              <th style={{ textAlign: "center" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginated.map((w) => (
              <tr
                key={w.id}
                className="categories-row categories-row--clickable"
                role="button"
                tabIndex={0}
                onClick={() => setStockWarehouse(w)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") setStockWarehouse(w);
                }}
              >
                <td className="entrepots-col-nom">
                  <div>{w.nom}</div>
                  <div style={{ color: "#64748b", fontSize: 12 }}>
                    {w.quantite} pièces · {w.nbReferences} produit{w.nbReferences > 1 ? "s" : ""}
                  </div>
                </td>
                <td>{w.type}</td>
                <td className="entrepots-col-localisation">{w.localisation || "—"}</td>
                <td className="entrepots-col-capacite">{w.capacite || "—"}</td>
                <td>{w.responsable || "—"}</td>
                <td className="categories-col-statut">
                  <StatusPill status={w.statut} toneByStatus={ENTREPOT_STATUS_TONE} />
                </td>
                <td className="categories-col-actions">
                  <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                    <RowActionsMenu
                      open={menuOpenId === w.id}
                      onOpenChange={(v) => setMenuOpenId(v ? w.id : null)}
                      items={[
                        { key: "view", label: "Voir le stock", icon: "eye" },
                        { key: "edit", label: "Modifier", icon: "edit" },
                        {
                          key: "status",
                          label: w.statut === "Désactivé" ? "Activer" : "Désactiver",
                          icon: "refresh",
                        },
                        { key: "delete", label: "Supprimer", icon: "trash", danger: true },
                      ]}
                      onAction={(key) => {
                        setMenuOpenId(null);
                        if (key === "view") setStockWarehouse(w);
                        else if (key === "edit") {
                          setEditing(w);
                          setFormError("");
                          setUpsertOpen(true);
                        } else if (key === "status") toggleStatus(w);
                        else if (key === "delete") setDeleteTarget(w);
                      }}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {paginated.length === 0 ? (
          <ListEmptyState
            icon="warehouse"
            title="Aucun entrepôt"
            hint="Ajoutez un lieu pour y ranger le stock."
          />
        ) : (
          <div style={{ padding: "12px 12px 14px" }}>
            <TablePagination
              page={page}
              pageCount={pageCount}
              totalItems={items.length}
              perPage={perPage}
              onPageChange={setPage}
              formatRange={(from, to, total) => `Affichage ${from} - ${to} sur ${total} entrepôts`}
            />
          </div>
        )}
      </div>
    </div>
  );
}
