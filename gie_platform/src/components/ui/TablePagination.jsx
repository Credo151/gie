import React from "react";

/**
 * Pagination simple pour tableaux — réutilisable sur toute liste paginée.
 */
export default function TablePagination({
  page,
  pageCount,
  totalItems,
  perPage,
  onPageChange,
  prevLabel = "Préc",
  nextLabel = "Suiv",
  formatRange = (from, to, total) => `Affichage ${from} - ${to} sur ${total}`,
}) {
  const from = totalItems === 0 ? 0 : (page - 1) * perPage + 1;
  const to = Math.min(page * perPage, totalItems);

  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        marginTop: 12,
      }}
    >
      <div style={{ color: "var(--brand-primary, #2563EB)" }}>
        {formatRange(from, to, totalItems)}
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page === 1}
          style={{ padding: "6px 10px", outline: "none" }}
        >
          {prevLabel}
        </button>
        {[...Array(pageCount)].map((_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onPageChange(i + 1)}
            style={{
              padding: "6px 10px",
              background: page === i + 1 ? "var(--brand-select, #DBEAFE)" : "transparent",
              outline: "none",
            }}
          >
            {i + 1}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onPageChange(Math.min(pageCount, page + 1))}
          disabled={page === pageCount}
          style={{ padding: "6px 10px", outline: "none" }}
        >
          {nextLabel}
        </button>
      </div>
    </div>
  );
}
