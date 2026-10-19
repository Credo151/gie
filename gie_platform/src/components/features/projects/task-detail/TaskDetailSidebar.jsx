import React from "react";
import { IconEdit } from "../icons/ProjectUiIcons";
import TaskActivityFeed from "./TaskActivityFeed";

export default function TaskDetailSidebar({
  activity,
  detailsHidden,
  onToggleDetails,
  onDelete,
}) {
  return (
    <aside className="task-detail-sidebar">
      <h3 className="task-detail-sidebar__title">Commentaires et activité</h3>
      <button type="button" className="task-detail-sidebar__toggle" onClick={onToggleDetails}>
        <IconEdit />
        {detailsHidden ? "Afficher les détails" : "Masquer les détails"}
      </button>
      <label className="task-detail-sidebar__composer">
        <span className="sr-only">Écrire un commentaire</span>
        <input type="text" className="task-detail-sidebar__input" placeholder="Ecrivez un commentaire..." />
      </label>
      <TaskActivityFeed items={activity} />
      {onDelete ? (
        <button
          type="button"
          className="btn-outline"
          style={{ marginTop: 16, color: "#ed3c14", borderColor: "#ed3c14" }}
          onClick={onDelete}
        >
          Supprimer la tâche
        </button>
      ) : null}
    </aside>
  );
}
