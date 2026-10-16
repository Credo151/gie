import React from "react";

export default function InboxStatusTabs({ filter, onChange }) {
  return (
    <div className="inbox-tabs" role="tablist" aria-label="Filtrer les tâches">
      <button
        type="button"
        role="tab"
        aria-selected={filter === "en_cours"}
        className={`inbox-tabs__btn${filter === "en_cours" ? " inbox-tabs__btn--active" : ""}`}
        onClick={() => onChange("en_cours")}
      >
        En cours
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={filter === "termine"}
        className={`inbox-tabs__btn${filter === "termine" ? " inbox-tabs__btn--active" : ""}`}
        onClick={() => onChange("termine")}
      >
        Terminer
      </button>
    </div>
  );
}
