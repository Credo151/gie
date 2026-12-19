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
  createMovement,
  deleteMovement,
  listMovements,
  listProduits,
  listWarehouses,
  updateMovement,
} from "../../services/produitsService";
import "../../styles/produits.css";

function localStamp(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:00`;
}

function formatMovementDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Interprète une date exportée en fr-FR (ex. 06/10/25 14:32) ou une chaîne ISO, sans décalage d'heure. */
function parseImportedDateTime(raw) {
  if (raw == null || raw === "") return localStamp(new Date());
  const s = String(raw).trim();
  const iso = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  if (iso) return `${iso[1]}T${iso[2]}:00`;
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{2,4})[,\s]+(\d{1,2}):(\d{2})$/);
  if (m) {
    const [, day, month, yRaw, hour, minute] = m;
    const year = yRaw.length === 2 ? `20${yRaw}` : yRaw;
    return `${year}-${month}-${day}T${hour.padStart(2, "0")}:${minute}:00`;
  }
  const fallback = new Date(s);
  return Number.isNaN(fallback.getTime()) ? localStamp(new Date()) : localStamp(fallback);
}

function movementToExportRow(m) {
  return {
    "Date et heure": formatMovementDate(m.at),
    Référence: m.ref,
    Produit: m.product,
    "Type de mouvement": m.movementType,
    De: m.fromLoc,
    Vers: m.toLoc,
    Quantité: m.quantity,
    Statut: m.status,
  };
}

function emptyDraft() {
  return {
    movementType: "Acquisition",
    productId: "",
    fromWarehouseId: "",
    toWarehouseId: "",
    quantity: "1",
    at: localStamp(new Date()).slice(0, 16),
  };
}

function warehouseChoices(warehouses, selectedId) {
  return warehouses.filter(
    (warehouse) => warehouse.statut === "Actif" || String(warehouse.id) === String(selectedId),
  );
}

function MovementModal({
  open,
  mode,
  initial,
  products,
  warehouses,
  saving,
  error,
  onClose,
  onSave,
}) {
  const [draft, setDraft] = useState(emptyDraft);
  const readOnly = mode === "view";

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setDraft({
        movementType: initial.movementType === "Transfert" ? "Transfert" : "Acquisition",
        productId: initial.productId ? String(initial.productId) : "",
        fromWarehouseId: initial.fromWarehouseId ? String(initial.fromWarehouseId) : "",
        toWarehouseId: initial.toWarehouseId ? String(initial.toWarehouseId) : "",
        quantity: String(initial.quantity || 1),
        at: String(initial.at || "").slice(0, 16),
      });
      return;
    }
    setDraft(emptyDraft());
  }, [open, initial]);

  if (!open) return null;

  const origins = warehouseChoices(warehouses, draft.fromWarehouseId);
  const destinations = warehouseChoices(warehouses, draft.toWarehouseId);
  const quantity = Number(draft.quantity);
  const samePlace = draft.movementType === "Transfert"
    && draft.fromWarehouseId
    && draft.fromWarehouseId === draft.toWarehouseId;
  const canSave = !readOnly
    && draft.productId
    && draft.toWarehouseId
    && Number.isInteger(quantity)
    && quantity >= 1
    && draft.at
    && (draft.movementType !== "Transfert" || (draft.fromWarehouseId && !samePlace));

  const title = mode === "view"
    ? "Détail du mouvement"
    : mode === "edit"
      ? "Modifier le mouvement"
      : "Nouveau mouvement";

  return (
    <SurfaceModal open={open} onClose={onClose} ariaLabel={title}>
      <div className="products-modal-header">
        <h3 className="products-modal-title">{title}</h3>
        <button type="button" className="products-modal-close" onClick={onClose} aria-label="Fermer">
          ✕
        </button>
      </div>
      <div className="product-edit-form">
        <p style={{ margin: "0 0 12px", color: "#64748b", fontSize: 13, lineHeight: 1.45 }}>
          Un transfert déplace des pièces déjà rangées. Une acquisition ajoute des pièces neuves dans l'entrepôt d'arrivée.
        </p>
        <div className="product-edit-fields">
          {initial?.ref ? (
            <label className="product-edit-field">
              <span>Référence</span>
              <input value={initial.ref} readOnly />
            </label>
          ) : null}
          <label className="product-edit-field">
            <span>Type</span>
            <select
              value={draft.movementType}
              disabled={readOnly}
              onChange={(e) => setDraft((current) => ({
                ...current,
                movementType: e.target.value,
                fromWarehouseId: e.target.value === "Acquisition" ? "" : current.fromWarehouseId,
              }))}
            >
              <option value="Acquisition">Acquisition</option>
              <option value="Transfert">Transfert</option>
            </select>
          </label>
          <label className="product-edit-field product-edit-field--full">
            <span>Produit</span>
            <select
              value={draft.productId}
              disabled={readOnly}
              onChange={(e) => setDraft((current) => ({ ...current, productId: e.target.value }))}
            >
              <option value="">Choisir un produit</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}{product.sku ? ` · ${product.sku}` : ""}
                </option>
              ))}
            </select>
          </label>
          {draft.movementType === "Transfert" ? (
            <label className="product-edit-field">
              <span>De</span>
              <select
                value={draft.fromWarehouseId}
                disabled={readOnly}
                onChange={(e) => setDraft((current) => ({ ...current, fromWarehouseId: e.target.value }))}
              >
                <option value="">Entrepôt d'origine</option>
                {origins.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>{warehouse.nom}</option>
                ))}
              </select>
            </label>
          ) : (
            <label className="product-edit-field">
              <span>De</span>
              <input value="—" readOnly />
            </label>
          )}
          <label className="product-edit-field">
            <span>Vers</span>
            <select
              value={draft.toWarehouseId}
              disabled={readOnly}
              onChange={(e) => setDraft((current) => ({ ...current, toWarehouseId: e.target.value }))}
            >
              <option value="">Entrepôt d'arrivée</option>
              {destinations.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>{warehouse.nom}</option>
              ))}
            </select>
          </label>
          <label className="product-edit-field">
            <span>Quantité</span>
            <input
              type="number"
              min="1"
              step="1"
              value={draft.quantity}
              readOnly={readOnly}
              onChange={(e) => setDraft((current) => ({ ...current, quantity: e.target.value }))}
            />
          </label>
          <label className="product-edit-field">
            <span>Date et heure</span>
            <input
              type="datetime-local"
              value={draft.at}
              readOnly={readOnly}
              onChange={(e) => setDraft((current) => ({ ...current, at: e.target.value }))}
            />
          </label>
        </div>
        {!products.length ? (
          <p style={{ margin: "8px 0 0", color: "#64748b", fontSize: 13 }}>
            Créez d'abord un produit.
          </p>
        ) : null}
        {!destinations.length ? (
          <p style={{ margin: "8px 0 0", color: "#64748b", fontSize: 13 }}>
            Ajoutez un entrepôt actif avant d'enregistrer un mouvement.
          </p>
        ) : null}
        {samePlace ? (
          <p role="alert" style={{ margin: "8px 0 0", color: "#dc2626", fontSize: 13 }}>
            L'origine et l'arrivée doivent être différentes.
          </p>
        ) : null}
        {error ? (
          <p role="alert" style={{ margin: "8px 0 0", color: "#dc2626", fontSize: 13 }}>
            {error}
          </p>
        ) : null}
        <div className="product-edit-footer">
          <button type="button" className="product-delete-btn product-delete-btn--cancel" onClick={onClose} disabled={saving}>
            {readOnly ? "Fermer" : "Annuler"}
          </button>
          {readOnly ? null : (
            <button
              type="button"
              className="product-edit-save-btn"
              disabled={saving || !canSave}
              onClick={() => onSave({
                movementType: draft.movementType,
                productId: Number(draft.productId),
                fromWarehouseId: draft.movementType === "Transfert" ? Number(draft.fromWarehouseId) : null,
                toWarehouseId: Number(draft.toWarehouseId),
                quantity,
                at: draft.at.length === 16 ? `${draft.at}:00` : draft.at,
              })}
            >
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
          )}
        </div>
      </div>
    </SurfaceModal>
  );
}

function findByName(list, name, field) {
  const wanted = String(name || "").trim().toLowerCase();
  if (!wanted || wanted === "—") return [];
  return list.filter((item) => String(item[field] || "").trim().toLowerCase() === wanted);
}

export default function Transferts() {
  const [items, setItems] = useState([]);
  const [products, setProducts] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [modal, setModal] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const perPage = 10;

  const charger = async () => {
    setError("");
    const [movements, catalog, places] = await Promise.all([
      listMovements(),
      listProduits(),
      listWarehouses(),
    ]);
    setItems(Array.isArray(movements) ? movements : []);
    setProducts(Array.isArray(catalog) ? catalog : []);
    setWarehouses(Array.isArray(places) ? places : []);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await charger();
      } catch (err) {
        if (active) setError(err.message || "Impossible de charger les mouvements");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  const safePage = Math.min(page, pageCount);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * perPage;
    return items.slice(start, start + perPage);
  }, [items, safePage]);
  const exportData = useMemo(() => items.map(movementToExportRow), [items]);

  const closeModal = () => {
    if (saving) return;
    setModal(null);
    setFormError("");
  };

  const saveMovement = async (payload) => {
    setSaving(true);
    setFormError("");
    try {
      if (modal?.mode === "edit" && modal.movement) {
        await updateMovement(modal.movement.id, payload);
      } else {
        await createMovement(payload);
        setPage(1);
      }
      await charger();
      setModal(null);
    } catch (err) {
      setFormError(err.message || "Enregistrement impossible");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setError("");
    try {
      await deleteMovement(deleteTarget.id);
      setDeleteTarget(null);
      await charger();
    } catch (err) {
      setDeleteTarget(null);
      setError(err.message || "Suppression impossible");
    }
  };

  const handleImport = async (rows) => {
    if (rows && !Array.isArray(rows)) {
      setError(rows.error || "Import impossible");
      return;
    }
    if (!rows?.length) return;
    setError("");
    try {
      for (let index = 0; index < rows.length; index += 1) {
        const row = rows[index];
        const productName = row.product || row.Produit || "";
        const toName = row.toLoc || row.Vers || row.vers || row.destination || "";
        if (!String(productName).trim() && !String(toName).trim()) continue;
        const productsMatch = findByName(products, productName, "name");
        if (!productsMatch.length) {
          throw new Error(`Ligne ${index + 1} : produit introuvable (${productName || "vide"})`);
        }
        if (productsMatch.length > 1) {
          throw new Error(`Ligne ${index + 1} : plusieurs produits portent le nom « ${productName} »`);
        }
        const typeRaw = String(row.movementType || row["Type de mouvement"] || row.type || "Transfert").trim().toLowerCase();
        const movementType = typeRaw === "acquisition" ? "Acquisition" : typeRaw === "transfert" ? "Transfert" : "";
        if (!movementType) throw new Error(`Ligne ${index + 1} : type de mouvement invalide`);
        const destinations = findByName(warehouses, toName, "nom").filter((place) => place.statut === "Actif");
        if (!destinations.length) {
          throw new Error(`Ligne ${index + 1} : entrepôt d'arrivée introuvable (${toName || "vide"})`);
        }
        let fromWarehouseId = null;
        if (movementType === "Transfert") {
          const fromName = row.fromLoc || row.De || row.de || row.source || "";
          const origins = findByName(warehouses, fromName, "nom").filter((place) => place.statut === "Actif");
          if (!origins.length) {
            throw new Error(`Ligne ${index + 1} : entrepôt d'origine introuvable (${fromName || "vide"})`);
          }
          fromWarehouseId = origins[0].id;
        }
        const quantity = Number(row.quantity || row.Quantité || row.qty);
        await createMovement({
          movementType,
          productId: productsMatch[0].id,
          fromWarehouseId,
          toWarehouseId: destinations[0].id,
          quantity,
          at: parseImportedDateTime(
            row.at || row.date || row["Date et heure"] || row["Date & Heure"] || row["Date & heure"] || "",
          ),
        });
      }
      await charger();
      setPage(1);
    } catch (err) {
      setError(err.message || "Import impossible");
      try {
        await charger();
      } catch {
        /* la liste déjà affichée reste en place */
      }
    }
  };

  if (loading) {
    return <LoadingState label="Chargement des mouvements…" />;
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
      <MovementModal
        open={Boolean(modal)}
        mode={modal?.mode || "create"}
        initial={modal?.movement || null}
        products={products}
        warehouses={warehouses}
        saving={saving}
        error={formError}
        onClose={closeModal}
        onSave={saveMovement}
      />
      <ConfirmDangerModal
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Supprimer ce mouvement ?"
        ariaLabel="Supprimer le mouvement"
        message={
          deleteTarget
            ? `Souhaitez-vous supprimer ${deleteTarget.ref} ? Le stock des entrepôts concernés sera remis comme avant ce mouvement.`
            : ""
        }
      />
      <ListPageHeader
        breadcrumb={
          <>
            Gestion produits /{" "}
            <span style={{ color: "var(--brand-primary, #2563EB)" }}>Transferts</span>
          </>
        }
        title="Mouvements de stock"
        actions={
          <>
            <ExporterButton
              data={exportData}
              filename="mouvements-stock-export.csv"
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
              onClick={() => {
                setFormError("");
                setModal({ mode: "create" });
              }}
            >
              <PlusIcon />
              <span> Nouveau mouvement </span>
            </button>
          </>
        }
      />

      <div className={`gp-list-card ${paginated.length === 0 ? "gp-list-card--empty" : ""}`}>
        <table className="products-table categories-table entrepots-table transferts-table">
          <colgroup>
            <col style={{ width: "12%" }} />
            <col style={{ width: "13%" }} />
            <col style={{ width: "16%" }} />
            <col style={{ width: "12%" }} />
            <col style={{ width: "12%" }} />
            <col style={{ width: "12%" }} />
            <col style={{ width: "8%" }} />
            <col style={{ width: "8%" }} />
            <col style={{ width: "7%" }} />
          </colgroup>
          <thead>
            <tr className="categories-thead">
              <th>Date &amp; Heure</th>
              <th>Référence</th>
              <th>Produit</th>
              <th>Type de mouvement</th>
              <th>De</th>
              <th>Vers</th>
              <th>Quantité</th>
              <th>Statut</th>
              <th style={{ textAlign: "center" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginated.map((row) => (
              <tr key={row.id} className="categories-row">
                <td className="transferts-col-datetime" title={formatMovementDate(row.at)}>
                  {formatMovementDate(row.at)}
                </td>
                <td className="transferts-col-ref" title={row.ref}>{row.ref}</td>
                <td className="transferts-col-product" title={row.product}>{row.product}</td>
                <td className="transferts-col-movement">{row.movementType}</td>
                <td className="transferts-col-loc" title={row.fromLoc}>{row.fromLoc}</td>
                <td className="transferts-col-loc" title={row.toLoc}>{row.toLoc}</td>
                <td>{row.quantity}</td>
                <td className="categories-col-statut">
                  <StatusPill status={row.status} />
                </td>
                <td className="categories-col-actions">
                  <div
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <RowActionsMenu
                      open={menuOpenId === row.id}
                      onOpenChange={(v) => setMenuOpenId(v ? row.id : null)}
                      items={[
                        { key: "view", label: "Voir détails", icon: "eye" },
                        { key: "edit", label: "Modifier", icon: "edit" },
                        {
                          key: "delete",
                          label: "Supprimer",
                          icon: "trash",
                          danger: true,
                        },
                      ]}
                      onAction={(key) => {
                        setMenuOpenId(null);
                        if (key === "view") setModal({ mode: "view", movement: row });
                        else if (key === "edit") {
                          setFormError("");
                          setModal({ mode: "edit", movement: row });
                        } else if (key === "delete") setDeleteTarget(row);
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
            icon="move"
            title="Aucun mouvement"
            hint="Les acquisitions et les transferts de stock apparaîtront ici."
          />
        ) : (
          <div style={{ padding: "12px 12px 14px" }}>
            <TablePagination
              page={safePage}
              pageCount={pageCount}
              totalItems={items.length}
              perPage={perPage}
              onPageChange={setPage}
              formatRange={(from, to, total) =>
                `Affichage ${from} - ${to} sur ${total} mouvements`
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}
