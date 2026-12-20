import React from "react";
import { IconSmiley } from "../icons/ProjectUiIcons";

export default function ChatHeader({ threadName, members = 0 }) {
  return (
    <header className="chat-header">
      <div className="chat-header__left">
        <span className="chat-header__icon">
          <IconSmiley />
        </span>
        <h2 className="chat-header__title">{threadName}</h2>
      </div>
      {members > 0 ? (
        <span className="chat-header__meta">
          {members} membre{members > 1 ? "s" : ""}
        </span>
      ) : null}
    </header>
  );
}
