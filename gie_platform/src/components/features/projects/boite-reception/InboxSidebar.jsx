import React from "react";
import { IconBackChevron } from "../icons/ProjectUiIcons";
import InboxStatusTabs from "./InboxStatusTabs";
import InboxTaskListItem from "./InboxTaskListItem";

export default function InboxSidebar({
  threads,
  loading = false,
  error = "",
  filter,
  onFilterChange,
  selectedThreadId,
  onSelectThread,
  onBack,
  showTabs = true,
}) {
  return (
    <aside className="inbox-sidebar">
      <div className="inbox-sidebar__top">
        <button type="button" className="inbox-sidebar__back" onClick={onBack} aria-label="Retour au tableau">
          <IconBackChevron />
        </button>
        {showTabs ? <InboxStatusTabs filter={filter} onChange={onFilterChange} /> : null}
      </div>
      <div className="inbox-sidebar__list">
        {error ? <p className="inbox-sidebar__note inbox-sidebar__note--error">{error}</p> : null}
        {!error && loading && threads.length === 0 ? (
          <p className="inbox-sidebar__note">Chargement…</p>
        ) : null}
        {!error && !loading && threads.length === 0 ? (
          <p className="inbox-sidebar__note">
            {!showTabs
              ? "Discussion indisponible pour ce projet."
              : filter === "termine"
                ? "Aucun projet terminé."
                : "Aucun projet en cours."}
          </p>
        ) : null}
        {threads.map((thread) => (
          <InboxTaskListItem
            key={thread.id}
            thread={thread}
            active={thread.id === selectedThreadId}
            onSelect={onSelectThread}
          />
        ))}
      </div>
    </aside>
  );
}
