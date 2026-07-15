import React from "react";
import { IconDownload, IconEye, IconPdf } from "../icons/ProjectUiIcons";

export default function TaskFilesBlock({ attachment }) {
  return (
    <section className="task-files-block">
      <h3 className="task-files-block__title">Les fichiers</h3>
      <div className="task-files-block__card">
        <IconPdf />
        <span className="task-files-block__name">{attachment.name}</span>
        <div className="task-files-block__actions">
          <button type="button" className="task-files-block__voir">
            <IconEye />
            Voir
          </button>
          <button type="button" className="task-files-block__download" aria-label="Télécharger">
            <IconDownload />
          </button>
        </div>
      </div>
    </section>
  );
}
