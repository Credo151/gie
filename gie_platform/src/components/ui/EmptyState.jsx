import React from "react";
import "../../styles/empty-state.css";

const PATHS = {
  box: (
    <>
      <path d="M21 8.5 12 4 3 8.5 12 13l9-4.5Z" />
      <path d="M3 8.5V16l9 4.5 9-4.5V8.5" />
      <path d="M12 13v7.5" />
    </>
  ),
  tag: (
    <>
      <path d="M20 13.5 12.5 21a2 2 0 0 1-2.8 0L3 14.3V4h10.3L20 10.7a2 2 0 0 1 0 2.8Z" />
      <circle cx="7.5" cy="7.5" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  warehouse: (
    <>
      <path d="M3 10.5 12 4l9 6.5" />
      <path d="M5 10v9h14v-9" />
      <path d="M9 19v-5h6v5" />
    </>
  ),
  move: (
    <>
      <path d="M7 7h11l-3-3" />
      <path d="M18 7l-3 3" />
      <path d="M17 17H6l3 3" />
      <path d="M6 17l3-3" />
    </>
  ),
  ticket: (
    <>
      <path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2.2a2.8 2.8 0 0 0 0 5.6V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2.2a2.8 2.8 0 0 0 0-5.6Z" />
      <path d="M14 5v2.5M14 10.8v2.4M14 16.5V19" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <path d="M15.5 5.2a3 3 0 0 1 0 5.6" />
      <path d="M17 14.2a5 5 0 0 1 3.5 4.8" />
    </>
  ),
  group: (
    <>
      <circle cx="12" cy="7.5" r="2.8" />
      <circle cx="5.5" cy="10" r="2.2" />
      <circle cx="18.5" cy="10" r="2.2" />
      <path d="M7.5 19a4.5 4.5 0 0 1 9 0" />
      <path d="M2.5 18a3.4 3.4 0 0 1 4-3.2M21.5 18a3.4 3.4 0 0 0-4-3.2" />
    </>
  ),
  invoice: (
    <>
      <path d="M6 3h9l4 4v14l-2.5-1.5L14 21l-2-1.5L10 21l-2.5-1.5L5 21V4a1 1 0 0 1 1-1Z" />
      <path d="M9 9h6M9 12.5h6M9 16h3.5" />
    </>
  ),
  "credit-note": (
    <>
      <path d="M6 3h12a1 1 0 0 1 1 1v17l-3-1.8-3 1.8-3-1.8L7 21l-2-1.2V4a1 1 0 0 1 1-1Z" />
      <path d="M9 11h6" />
      <path d="m11 8-2 3 2 3" />
    </>
  ),
  repeat: (
    <>
      <path d="M17 2.5 20.5 6 17 9.5" />
      <path d="M3.5 11V9.5A3.5 3.5 0 0 1 7 6h13.5" />
      <path d="M7 21.5 3.5 18 7 14.5" />
      <path d="M20.5 13v1.5A3.5 3.5 0 0 1 17 18H3.5" />
    </>
  ),
  document: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
      <path d="M14 3v5h5" />
      <path d="M9 13h6M9 17h4" />
    </>
  ),
  folder: (
    <>
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
    </>
  ),
  truck: (
    <>
      <path d="M3 6h11v10H3Z" />
      <path d="M14 10h4l3 3v3h-7" />
      <circle cx="7" cy="17.5" r="1.8" />
      <circle cx="17.5" cy="17.5" r="1.8" />
    </>
  ),
  project: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M8 4v16M3 9h5M13 9h5M13 13h3" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m20 20-4.2-4.2" />
      <path d="M8.5 11h5" />
    </>
  ),
};

export function EmptyStateIcon({ name = "box", size = 30 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {PATHS[name] || PATHS.box}
    </svg>
  );
}

/**
 * État vide d'une liste ou d'un onglet.
 * - `filtered` : la liste a des éléments mais aucun ne correspond aux filtres
 *   (icône loupe, bouton « Réinitialiser les filtres » si `onResetFilters`).
 * - `compact` : version réduite pour les onglets de fiche.
 */
export default function EmptyState({
  icon = "box",
  title,
  hint,
  actions = null,
  filtered = false,
  onResetFilters,
  compact = false,
  className = "",
}) {
  const shownIcon = filtered ? "search" : icon;
  const shownTitle = filtered ? "Aucun résultat" : title;
  const shownHint = filtered
    ? hint || "Aucun élément ne correspond à vos critères. Modifiez la recherche ou les filtres."
    : hint;
  return (
    <div
      className={`ui-empty${compact ? " ui-empty--compact" : ""}${filtered ? " ui-empty--filtered" : ""}${className ? ` ${className}` : ""}`}
      role="status"
    >
      <div className="ui-empty__icon">
        <EmptyStateIcon name={shownIcon} size={compact ? 24 : 30} />
      </div>
      {shownTitle ? <p className="ui-empty__title">{shownTitle}</p> : null}
      {shownHint ? <p className="ui-empty__hint">{shownHint}</p> : null}
      {filtered && onResetFilters ? (
        <div className="ui-empty__actions">
          <button type="button" className="btn-outline" onClick={onResetFilters}>
            Réinitialiser les filtres
          </button>
        </div>
      ) : actions ? (
        <div className="ui-empty__actions">{actions}</div>
      ) : null}
    </div>
  );
}

/** Lignes fantômes pendant le chargement d'une liste. */
export function ListSkeleton({ rows = 5, label = "Chargement…" }) {
  return (
    <div className="ui-skeleton" role="status" aria-live="polite" aria-label={label}>
      <div className="ui-skeleton__head" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="ui-skeleton__row">
          <span style={{ width: "22%" }} />
          <span style={{ width: "30%" }} />
          <span style={{ width: "16%" }} />
          <span style={{ width: "12%" }} />
        </div>
      ))}
    </div>
  );
}
