import React from "react";
import { IconChecklist, IconClock, IconPaperclip, IconTag } from "../icons/ProjectUiIcons";

const ACTIONS = [
  { key: "tags", label: "Étiquettes", Icon: IconTag },
  { key: "date", label: "Date", Icon: IconClock },
  { key: "checklist", label: "Check-lists", Icon: IconChecklist },
  { key: "attach", label: "Pièce joindre", Icon: IconPaperclip },
];

export default function TaskActionBar({ onAction }) {
  return (
    <div className="task-action-bar">
      {ACTIONS.map(({ key, label, Icon }) => (
        <button key={key} type="button" className="task-action-bar__btn" onClick={() => onAction?.(key)}>
          <Icon />
          {label}
        </button>
      ))}
    </div>
  );
}
