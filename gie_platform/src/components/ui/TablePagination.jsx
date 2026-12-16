import React from "react";
import "../../styles/table-pagination.css";

/** Numéros visibles : tous s'il y en a peu, sinon la page courante et ses voisines. */
function visiblePages(page, pageCount) {
  if (pageCount <= 7) {
    return Array.from({ length: pageCount }, (_, index) => index + 1);
  }
  const items = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(pageCount - 1, page + 1);
  if (start > 2) items.push("left");
  for (let number = start; number <= end; number += 1) items.push(number);
  if (end < pageCount - 1) items.push("right");
  items.push(pageCount);
  return items;
}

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
  const safeCount = Math.max(1, pageCount || 1);
  const hasRange = Number.isFinite(totalItems) && Number.isFinite(perPage);
  const from = !hasRange || totalItems === 0 ? 0 : (page - 1) * perPage + 1;
  const to = hasRange ? Math.min(page * perPage, totalItems) : 0;
  const pages = visiblePages(page, safeCount);

  return (
    <div className="table-pagination">
      {hasRange ? (
        <div className="table-pagination__range">{formatRange(from, to, totalItems)}</div>
      ) : (
        <span />
      )}
      <div className="table-pagination__controls">
        <button
          type="button"
          className="table-pagination__btn"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
        >
          {prevLabel}
        </button>
        {pages.map((item) =>
          typeof item === "number" ? (
            <button
              key={item}
              type="button"
              className="table-pagination__btn"
              aria-current={page === item ? "page" : undefined}
              onClick={() => onPageChange(item)}
            >
              {item}
            </button>
          ) : (
            <span key={item} className="table-pagination__ellipsis" aria-hidden="true">
              …
            </span>
          ),
        )}
        <button
          type="button"
          className="table-pagination__btn"
          onClick={() => onPageChange(Math.min(safeCount, page + 1))}
          disabled={page >= safeCount}
        >
          {nextLabel}
        </button>
      </div>
    </div>
  );
}
