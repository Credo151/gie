import React, { useState } from "react";
import RowActionsMenu from "../../../ui/RowActionsMenu";
import { IconChevronDown, IconClose, IconMoreHorizontal } from "../icons/ProjectUiIcons";

export default function TaskDetailHeader({ columnTitle, projectName, onClose }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="task-detail-header">
      <div className="task-detail-header__left">
        <span className="task-detail-header__status">{columnTitle}</span>
        <button type="button" className="task-detail-header__project" aria-haspopup="listbox">
          {projectName}
          <IconChevronDown />
        </button>
      </div>
      <div className="task-detail-header__actions">
        <button type="button" className="task-detail-header__close" onClick={onClose} aria-label="Fermer">
          <IconClose />
        </button>
        <RowActionsMenu
          open={menuOpen}
          onOpenChange={setMenuOpen}
          triggerLabel={<IconMoreHorizontal />}
          triggerClassName="task-detail-header__menu-trigger products-actions-trigger"
          panelClassName="gestion-projets-actions-panel"
          items={[
            { key: "duplicate", label: "Dupliquer la tâche", icon: "edit" },
            { key: "archive", label: "Archiver", icon: "trash" },
          ]}
          onAction={() => {}}
        />
      </div>
    </header>
  );
}
