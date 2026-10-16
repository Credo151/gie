import React from "react";
import { IconBackChevron } from "../icons/ProjectUiIcons";
import InboxStatusTabs from "./InboxStatusTabs";
import InboxTaskListItem from "./InboxTaskListItem";

export default function InboxSidebar({
  threads,
  filter,
  onFilterChange,
  selectedThreadId,
  onSelectThread,
  onBack,
}) {
  return (
    <aside className="inbox-sidebar">
      <div className="inbox-sidebar__top">
        <button type="button" className="inbox-sidebar__back" onClick={onBack} aria-label="Retour au tableau">
          <IconBackChevron />
        </button>
        <InboxStatusTabs filter={filter} onChange={onFilterChange} />
      </div>
      <div className="inbox-sidebar__list">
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
