import React from "react";
import FilterSlidersIcon from "../../icons/FilterSlidersIcon";
import "../../../styles/rh-list-filters.css";

/**
 * Bouton « Filtres » + icône — à placer à droite du titre des listes.
 * `activeCount` : nombre de filtres appliqués, affiché en pastille (même panneau fermé).
 */
export default function RhListFilterToggle({
  open,
  onToggle,
  controlsId,
  activeCount = 0,
  className = "",
}) {
  const count = Number(activeCount) || 0;
  const label = open ? "Masquer les filtres" : "Afficher les filtres";
  return (
    <button
      type="button"
      className={`rh-list-filter-toggle${open ? " is-active" : ""}${count ? " has-filters" : ""}${className ? ` ${className}` : ""}`}
      aria-label={count ? `${label} (${count} actif${count > 1 ? "s" : ""})` : label}
      aria-expanded={open}
      aria-controls={controlsId}
      onClick={onToggle}
    >
      <span className="rh-list-filter-toggle__label">Filtres</span>
      <FilterSlidersIcon />
      {count ? (
        <span className="rh-list-filter-toggle__count" aria-hidden>
          {count}
        </span>
      ) : null}
    </button>
  );
}
