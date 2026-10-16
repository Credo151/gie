import React from "react";
import { IconSmiley } from "../icons/ProjectUiIcons";

export default function InboxTaskListItem({ thread, active, onSelect }) {
  return (
    <button
      type="button"
      className={`inbox-task-item${active ? " inbox-task-item--active" : ""}`}
      onClick={() => onSelect(thread.id)}
    >
      <span className="inbox-task-item__icon-wrap">
        <IconSmiley />
        <span className="inbox-task-item__dot" aria-hidden />
      </span>
      <span className="inbox-task-item__body">
        <span className="inbox-task-item__head">
          <span className="inbox-task-item__name">{thread.name}</span>
          {thread.unread > 0 ? (
            <span className="inbox-task-item__badge">{thread.unread}</span>
          ) : null}
        </span>
        <span className="inbox-task-item__preview">{thread.preview}</span>
      </span>
    </button>
  );
}
