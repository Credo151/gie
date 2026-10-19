import React from "react";
import TaskActionBar from "./TaskActionBar";
import TaskDescriptionBlock from "./TaskDescriptionBlock";
import TaskFilesBlock from "./TaskFilesBlock";
import TaskMembersRow from "./TaskMembersRow";

const TAG_COLORS = ["#8e3b12", "#2f5d50", "#5c534d", "#b8730a"];

export default function TaskDetailMain({ detail, onAction, onSaveDescription }) {
  return (
    <div className="task-detail-main">
      <div className="task-detail-main__title-row">
        <span className="task-detail-main__checkbox" aria-hidden />
        <h2 className="task-detail-main__title">{detail.title}</h2>
        <span className="task-detail-main__deadline-pill">
          {detail.deadline ? `Date limite ${detail.deadline}` : "Sans échéance"}
        </span>
      </div>

      {detail.tags?.length ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
          {detail.tags.map((tag, i) => (
            <span
              key={tag}
              style={{
                fontSize: 12,
                padding: "3px 10px",
                borderRadius: 999,
                background: "rgba(142,59,18,0.12)",
                color: TAG_COLORS[i % TAG_COLORS.length],
              }}
            >
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      {detail.checklist?.length ? (
        <ul style={{ margin: "0 0 12px", paddingLeft: 18 }}>
          {detail.checklist.map((item, i) => (
            <li key={`${item.label || item}-${i}`} style={{ marginBottom: 4 }}>
              <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input
                  type="checkbox"
                  checked={Boolean(item.done)}
                  onChange={() => onAction?.("toggle-checklist", i)}
                />
                <span style={{ textDecoration: item.done ? "line-through" : "none" }}>
                  {item.label || item}
                </span>
              </label>
            </li>
          ))}
        </ul>
      ) : null}

      <TaskActionBar onAction={onAction} />
      <TaskMembersRow members={detail.members} />
      <TaskDescriptionBlock
        description={detail.description}
        locked={detail.locked}
        onSave={onSaveDescription}
      />
      {detail.attachment ? <TaskFilesBlock attachment={detail.attachment} /> : null}
    </div>
  );
}
