import React, { useState } from "react";
import SurfaceModal from "../../../ui/SurfaceModal";
import { TASK_ACTIVITY } from "../../../../mocks/projetTaskDetailSample";
import TaskDetailHeader from "./TaskDetailHeader";
import TaskDetailMain from "./TaskDetailMain";
import TaskDetailSidebar from "./TaskDetailSidebar";
import "../../../../styles/projet-task-detail.css";

export default function TaskDetailModal({ open, onClose, detail }) {
  const [detailsHidden, setDetailsHidden] = useState(false);

  if (!open || !detail) return null;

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
          <TaskDetailMain detail={detail} onAction={(key) => window.alert(`${key} (démo)`)} />
        ) : null}
        <TaskDetailSidebar
          activity={TASK_ACTIVITY}
          detailsHidden={detailsHidden}
          onToggleDetails={() => setDetailsHidden((v) => !v)}
        />
      </div>
    </SurfaceModal>
  );
}
