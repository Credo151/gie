import React from "react";
import RowActionsMenu from "../../../ui/RowActionsMenu";
import { IconPhone, IconSmiley, IconVideo } from "../icons/ProjectUiIcons";

export default function ChatHeader({ threadName, menuOpen, onMenuOpenChange }) {
  return (
    <header className="chat-header">
      <div className="chat-header__left">
        <span className="chat-header__icon">
          <IconSmiley />
        </span>
        <h2 className="chat-header__title">{threadName}</h2>
      </div>
      <div className="chat-header__actions">
        <button type="button" className="chat-header__action-btn" aria-label="Appel vocal">
          <IconPhone />
        </button>
        <button type="button" className="chat-header__action-btn" aria-label="Appel vidéo">
          <IconVideo />
        </button>
        <RowActionsMenu
          open={menuOpen}
          onOpenChange={onMenuOpenChange}
          triggerLabel="⋮"
          triggerClassName="chat-header__action-btn products-actions-trigger"
          panelClassName="gestion-projets-actions-panel"
          items={[
            { key: "info", label: "Infos du fil", icon: "eye" },
            { key: "mute", label: "Couper les notifications", icon: "ban" },
          ]}
          onAction={() => {}}
        />
      </div>
    </header>
  );
}
