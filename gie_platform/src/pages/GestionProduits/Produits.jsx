import React, { useEffect, useMemo, useState } from "react";
import ExporterButton from "../../components/shared/ExporterButton";
import ImporterButton from "../../components/shared/ImporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import ListPageHeader from "../../components/ui/ListPageHeader";
import TablePagination from "../../components/ui/TablePagination";
import ImagePreviewStub from "../../components/ui/ImagePreviewStub";
import StatusPill from "../../components/ui/StatusPill";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import SuccessFeedbackModal from "../../components/ui/SuccessFeedbackModal";
import ProductDetailModal from "../../components/features/products/ProductDetailModal";
import ProductEditModal from "../../components/features/products/ProductEditModal";
import { SAMPLE_PRODUCTS } from "../../mocks/productsSample";
import RhListFilterToggle from "../../components/features/ressources-humaines/RhListFilterToggle";
import "../../styles/produits.css";

export default function Produits() {
  const [items, setItems] = useState(SAMPLE_PRODUCTS);
  const [page, setPage] = useState(1);
  const perPage = 10;
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("");
  const [filtreCategorie, setFiltreCategorie] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [selectedId, setSelectedId] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createSeed, setCreateSeed] = useState(0);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [menuOpenId, setMenuOpenId] = useState(null);

  const categories = useMemo(
    () =>
      [...new Set(items.map((p) => p.category).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, "fr"),
      ),
    [items],
  );

  const filtered = useMemo(() => {
    let list = items;
    const q = recherche.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.name?.toLowerCase().includes(q) ||
          p.sku?.toLowerCase().includes(q) ||
          p.category?.toLowerCase().includes(q),
      );
    }
    if (filtreStatut) list = list.filter((p) => p.status === filtreStatut);
    if (filtreCategorie) list = list.filter((p) => p.category === filtreCategorie);
    return list;
  }, [items, recherche, filtreStatut, filtreCategorie]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));

  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return filtered.slice(start, start + perPage);
  }, [filtered, page]);

  useEffect(() => {
    setPage(1);
  }, [recherche, filtreStatut, filtreCategorie]);

  const selectedProduct = useMemo(
    () => items.find((p) => p.id === selectedId) || null,
    [items, selectedId],
  );

  const handleImport = (rows) => {
    if (!rows || !rows.length) return;
    const parsed = rows.map((r, idx) => ({
      id: items.length + idx + 1,
      image: "",
      name: r.name || r.Nom || r.product || r.Product || "Import " + (idx + 1),
      sku: r.sku || r.SKU || "",
      category: r.category || r.Catégorie || "",
      stock: Number(r.stock || r.Stock || 0),
      price: r.price || r.Prix || "",
      status: r.status || r.Statut || "Actif",
    }));
    setItems((s) => [...s, ...parsed]);
    setPage(Math.ceil((items.length + parsed.length) / perPage));
  };

  /** Produit vierge ; l'id temporaire change à chaque ouverture pour réinitialiser le formulaire. */
  const newProductTemplate = useMemo(
    () => ({
      id: `new-${createSeed}`,
      image: "",
      name: "",
      sku: "",
      category: "",
      stock: 0,
      price: "",
      status: "Actif",
      description: "",
    }),
    [createSeed],
  );

  const openCreate = () => {
    setCreateSeed((n) => n + 1);
    setCreateOpen(true);
    setDetailOpen(false);
    setEditOpen(false);
    setDeleteOpen(false);
    setSuccessOpen(false);
    setMenuOpenId(null);
  };

  const saveCreate = (draft) => {
    const nextId = items.reduce((max, p) => Math.max(max, Number(p.id) || 0), 0) + 1;
    const created = {
      ...draft,
      id: nextId,
      sku: draft.sku || `SKU-${String(nextId).padStart(3, "0")}`,
    };
    setItems((prev) => [created, ...prev]);
    // Les filtres actifs pourraient masquer le nouveau produit : on les réinitialise.
    setRecherche("");
    setFiltreStatut("");
    setFiltreCategorie("");
    setPage(1);
    setCreateOpen(false);
    setSelectedId(nextId);
    setDetailOpen(true);
  };

  const openDetails = (product) => {
    setSelectedId(product.id);
    setDetailOpen(true);
    setEditOpen(false);
    setDeleteOpen(false);
    setSuccessOpen(false);
    setMenuOpenId(null);
  };

  const openEdit = (product) => {
    setSelectedId(product.id);
    setEditOpen(true);
    setDetailOpen(false);
    setDeleteOpen(false);
    setSuccessOpen(false);
    setMenuOpenId(null);
  };

  const openDelete = (product) => {
    setSelectedId(product.id);
    setDeleteOpen(true);
    setMenuOpenId(null);
  };

  const confirmDelete = () => {
    const id = selectedId;
    setItems((prev) => prev.filter((p) => p.id !== id));
    setDeleteOpen(false);
    setDetailOpen(false);
    setEditOpen(false);
    setSuccessOpen(true);
    setSelectedId(null);
  };

  const saveEdit = (draft) => {
    setItems((prev) =>
      prev.map((p) => (p.id === draft.id ? { ...p, ...draft } : p)),
    );
    setEditOpen(false);
    setDetailOpen(true);
  };

  const toggleDeactivate = (product) => {
    setItems((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, status: "Inactif" } : p)),
    );
    setMenuOpenId(null);
  };

  return (
    <div style={{ padding: 20 }}>
      <ProductDetailModal
        open={detailOpen}
        product={selectedProduct}
        onClose={() => setDetailOpen(false)}
        onEdit={() => selectedProduct && openEdit(selectedProduct)}
      />
      <ProductEditModal
        open={editOpen}
        product={selectedProduct}
        onClose={() => setEditOpen(false)}
        onSave={saveEdit}
      />
      <ProductEditModal
        mode="create"
        open={createOpen}
        product={newProductTemplate}
        categories={categories}
        onClose={() => setCreateOpen(false)}
        onSave={saveCreate}
      />
      <ConfirmDangerModal
        open={deleteOpen}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={confirmDelete}
        ariaLabel="Supprimer le produit"
        subjectType="produit"
        message="Cette action est irréversible. Voulez-vous vraiment supprimer ce produit ?"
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
            <span style={{ color: "var(--brand-primary, #2563EB)" }}>Produits</span>
          </>
        }
        title="Liste des produits"
        titleTrailing={
          <RhListFilterToggle
            open={filtersOpen}
            onToggle={() => setFiltersOpen((o) => !o)}
            controlsId="produits-list-filters"
          />
        }
        actions={
          <>
            <ExporterButton
              data={filtered}
              filename="produits-export.csv"
              className="btn-outline"
            >
              Exporter
            </ExporterButton>
            <ImporterButton onImport={handleImport} className="btn-outline">
              Importer
            </ImporterButton>
            <button type="button" className="btn-primary" onClick={openCreate}>
              <PlusIcon />
              <span> Nouveau produit </span>
            </button>
          </>
        }
      />

      {filtersOpen ? (
        <div id="produits-list-filters" className="rh-list-filters">
          <label className="rh-list-filter rh-list-filter--search">
            <span>Recherche</span>
            <input
              type="search"
              className="crm-input"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Nom, SKU, catégorie…"
            />
          </label>
          <label className="rh-list-filter">
            <span>Catégorie</span>
            <select
              className="crm-select"
              value={filtreCategorie}
              onChange={(e) => setFiltreCategorie(e.target.value)}
            >
              <option value="">Toutes les catégories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="rh-list-filter">
            <span>Statut</span>
            <select
              className="crm-select"
              value={filtreStatut}
              onChange={(e) => setFiltreStatut(e.target.value)}
            >
              <option value="">Tous les statuts</option>
              <option value="Actif">Actif</option>
              <option value="Inactif">Inactif</option>
            </select>
          </label>
          <div className="rh-list-filter-reset">
            <button
              type="button"
              className="btn-outline"
              onClick={() => {
                setRecherche("");
                setFiltreStatut("");
                setFiltreCategorie("");
              }}
            >
              Réinitialiser
            </button>
          </div>
        </div>
      ) : null}

      <div style={{ background: "#fff", borderRadius: 10, padding: 8 }}>
        <table className="products-table">
          <thead>
            <tr className="products-thead" style={{ textAlign: "left" }}>
              <th className="products-cell cell-image">Image</th>
              <th className="products-cell cell-name">Produit</th>
              <th className="products-cell cell-sku">SKU</th>
              <th className="products-cell cell-category">Catégorie</th>
              <th className="products-cell cell-stock">Stock</th>
              <th className="products-cell cell-price">Prix</th>
              <th className="products-cell cell-status">Statut</th>
              <th className="products-cell cell-actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginated.map((p) => (
              <tr
                key={p.id}
                className="products-row products-row--clickable"
                role="button"
                tabIndex={0}
                onClick={() => openDetails(p)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") openDetails(p);
                }}
              >
                <td className="products-cell cell-image">
                  <ImagePreviewStub name={p.name} src={p.image} variant="sm" />
                </td>
                <td className="products-cell cell-name">{p.name}</td>
                <td className="products-cell cell-sku">{p.sku}</td>
                <td className="products-cell cell-category">{p.category}</td>
                <td className="products-cell cell-stock">{p.stock}</td>
                <td className="products-cell cell-price">{p.price}</td>
                <td className="products-cell cell-status">
                  <StatusPill status={p.status} />
                </td>
                <td className="products-cell cell-actions">
                  <div
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <RowActionsMenu
                      open={menuOpenId === p.id}
                      onOpenChange={(v) => setMenuOpenId(v ? p.id : null)}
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
                          key: "deactivate",
                          label: "Désactiver",
                          icon: "ban",
                          disabled: p.status !== "Actif",
                        },
                      ]}
                      onAction={(action) => {
                        if (action === "view") openDetails(p);
                        else if (action === "edit") openEdit(p);
                        else if (action === "delete") openDelete(p);
                        else if (action === "deactivate") toggleDeactivate(p);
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
          totalItems={filtered.length}
          perPage={perPage}
          onPageChange={setPage}
          formatRange={(from, to, total) =>
            `Affichage ${from} - ${to} sur ${total} produits`
          }
        />
      </div>
    </div>
  );
}
