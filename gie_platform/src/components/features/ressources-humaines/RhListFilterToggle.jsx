import React from "react";
import FilterSlidersIcon from "../../icons/FilterSlidersIcon";
import "../../../styles/rh-list-filters.css";

/** Bouton « Filtres » + icône — à placer à droite du titre des listes RH. */
export default function RhListFilterToggle({
  open,
  onToggle,
  controlsId,
  className = "",
}) {
  return (
    <button
      type="button"
      className={`rh-list-filter-toggle${open ? " is-active" : ""}${className ? ` ${className}` : ""}`}
      aria-label={open ? "Masquer les filtres" : "Afficher les filtres"}
      aria-expanded={open}
      aria-controls={controlsId}
      onClick={onToggle}
    >
      <span className="rh-list-filter-toggle__label">Filtres</span>
      <FilterSlidersIcon />
    </button>
  );
}
