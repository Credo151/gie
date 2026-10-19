import React, { useState } from "react";
import SurfaceModal from "../../../ui/SurfaceModal";
import { TASK_ACTIVITY } from "../../../../mocks/projetTaskDetailSample";
import TaskDetailHeader from "./TaskDetailHeader";
import TaskDetailMain from "./TaskDetailMain";
import TaskDetailSidebar from "./TaskDetailSidebar";
import "../../../../styles/projet-task-detail.css";

export default function TaskDetailModal({ open, onClose, detail, onSave, onDelete }) {
  const [detailsHidden, setDetailsHidden] = useState(false);

  if (!open || !detail) return null;

  const guardLocked = () => {
    if (detail.locked) {
      window.alert("Projet verrouillé.");
      return true;
    }
    return false;
  };

  const handleAction = async (key, extra) => {
    if (key === "toggle-checklist") {
      if (guardLocked()) return;
      const checklist = [...(detail.checklist || [])].map((item, i) => {
        if (i !== extra) return item;
        if (typeof item === "string") return { label: item, done: true };
        return { ...item, done: !item.done };
      });
      await onSave?.({ checklist });
      return;
    }

    if (guardLocked()) return;

    if (key === "tags") {
      const current = (detail.tags || []).join(", ");
      const value = window.prompt("Étiquettes (séparées par des virgules) :", current);
      if (value == null) return;
      const tags = value
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      await onSave?.({ tags });
      return;
    }

    if (key === "date") {
      const current = detail.deadline || "";
      const value = window.prompt("Date limite (texte libre) :", current);
      if (value == null) return;
      const trimmed = String(value).trim();
      await onSave?.({
        deadlineLine: trimmed ? `Date limite ${trimmed.toUpperCase()}` : "",
      });
      return;
    }

    if (key === "checklist") {
      const value = window.prompt("Nouvel élément de check-list :");
      if (value == null || !String(value).trim()) return;
      const checklist = [
        ...(detail.checklist || []),
        { label: String(value).trim(), done: false },
      ];
      await onSave?.({ checklist });
      return;
    }

    if (key === "attach") {
      const name = window.prompt("Nom du fichier joint :", detail.attachment?.name || "");
      if (name == null || !String(name).trim()) return;
      await onSave?.({
        attachment: {
          name: String(name).trim(),
          size: detail.attachment?.size || "—",
        },
        filesCount: 1,
      });
    }
  };

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className="task-detail-modal"
      ariaLabel={`Tâche : ${detail.title}`}
    >
      <TaskDetailHeader
        columnTitle={detail.columnTitle}
        projectName={detail.projectName}
        onClose={onClose}
      />
      <div className={`task-detail-modal__body${detailsHidden ? " task-detail-modal__body--sidebar-only" : ""}`}>
        {!detailsHidden ? (
          <TaskDetailMain
            detail={detail}
            onAction={handleAction}
            onSaveDescription={async (description) => {
              if (guardLocked()) return;
              await onSave?.({ description });
            }}
          />
        ) : null}
        <TaskDetailSidebar
          activity={TASK_ACTIVITY}
          detailsHidden={detailsHidden}
          onToggleDetails={() => setDetailsHidden((v) => !v)}
          onDelete={
            onDelete
              ? () => {
                  if (guardLocked()) return;
                  onDelete();
                }
              : undefined
          }
        />
      </div>
    </SurfaceModal>
  );
}
