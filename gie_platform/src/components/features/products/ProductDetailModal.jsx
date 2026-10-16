import React from "react";
import SurfaceModal from "../../ui/SurfaceModal";
import StatusPill from "../../ui/StatusPill";
import ImagePreviewStub from "../../ui/ImagePreviewStub";
import { TableActionIcon } from "../../icons/TableActionIcons";

/** Fiche lecture seule d’un produit — réutilisable hors page Produits si besoin. */
export default function ProductDetailModal({ open, product, onClose, onEdit }) {
  if (!product) return null;
  return (
    <SurfaceModal open={open} onClose={onClose} ariaLabel="Fiche produit">
      <div className="products-modal-header">
        <h3 className="products-modal-title">Fiche produit</h3>
        <button
          type="button"
          className="products-modal-close"
          onClick={onClose}
          aria-label="Fermer"
        >
          ✕
        </button>
      </div>

      <div className="product-detail-grid">
        <div className="product-detail-image">
          <ImagePreviewStub
            name={product.name}
            src={product.image}
            variant="xl"
          />
        </div>

        <div className="product-detail-meta">
          <div className="product-detail-meta-top">
            <div className="product-detail-kv">
              <span className="product-detail-label">Statut</span>
              <StatusPill status={product.status} />
            </div>
            <div className="product-detail-kv">
              <span className="product-detail-label">SKU</span>
              <span className="product-detail-chip">{product.sku || "—"}</span>
            </div>
            <div className="product-detail-kv">
              <span className="product-detail-label">Stock</span>
              <span className="product-detail-value">
                {product.stock ?? "—"}/pièces
              </span>
            </div>
          </div>

          <div className="product-detail-grid-row">
            <div className="product-detail-kv product-detail-kv--stacked">
              <span className="product-detail-label">Nom</span>
              <span className="product-detail-value">
                {product.name || "—"}
              </span>
            </div>
            <div className="product-detail-kv product-detail-kv--stacked">
              <span className="product-detail-label">Catégorie</span>
              <span className="product-detail-value">
                {product.category || "—"}
              </span>
            </div>
          </div>

          <div className="product-detail-sep product-detail-sep--compact" />

          <div className="product-detail-desc-row">
            <span className="product-detail-label">Description</span>
            <span className="product-detail-desc-text">
              {product.description?.trim()
                ? product.description
                : "Aucune description fournie pour ce produit."}
            </span>
          </div>
        </div>
      </div>

      <div className="product-detail-footer">
        <div className="product-detail-price">{product.price || "—"}</div>
        <button
          type="button"
          className="product-detail-edit-btn"
          onClick={onEdit}
        >
          <span aria-hidden className="product-detail-edit-icon">
            <TableActionIcon name="edit" />
          </span>
          Modifier le produit
        </button>
      </div>
    </SurfaceModal>
  );
}
