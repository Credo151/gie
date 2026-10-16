import React from "react";
import { IconEdit } from "../icons/ProjectUiIcons";

export default function TaskDescriptionBlock({ description }) {
  return (
    <section className="task-desc-block">
      <div className="task-desc-block__head">
        <h3 className="task-desc-block__title">Description</h3>
        <button type="button" className="task-desc-block__edit">
          <IconEdit />
          Modifier
        </button>
      </div>
      <p className="task-desc-block__text">{description}</p>
    </section>
  );
}
