import React from "react";
import TaskActionBar from "./TaskActionBar";
import TaskDescriptionBlock from "./TaskDescriptionBlock";
import TaskFilesBlock from "./TaskFilesBlock";
import TaskMembersRow from "./TaskMembersRow";

export default function TaskDetailMain({ detail, onAction }) {
  return (
    <div className="task-detail-main">
      <div className="task-detail-main__title-row">
        <span className="task-detail-main__checkbox" aria-hidden />
        <h2 className="task-detail-main__title">{detail.title}</h2>
        <span className="task-detail-main__deadline-pill">Date limite {detail.deadline}</span>
      </div>

      <TaskActionBar onAction={onAction} />
      <TaskMembersRow members={detail.members} />
      <TaskDescriptionBlock description={detail.description} />
      {detail.attachment ? <TaskFilesBlock attachment={detail.attachment} /> : null}
    </div>
  );
}
