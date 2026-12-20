import React from "react";

function initials(name) {
  const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] || "?").concat(parts[1]?.[0] || "").toUpperCase();
}

/** Heure du jour, ou jour + heure pour un message plus ancien. */
function formatTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  const hour = date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  if (date.toDateString() === new Date().toDateString()) return hour;
  return `${date.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })} ${hour}`;
}

export default function ChatMessage({ message }) {
  return (
    <article className={`chat-message${message.mine ? " chat-message--mine" : ""}`}>
      <span className="chat-message__avatar" aria-hidden>
        {initials(message.author)}
      </span>
      <div className="chat-message__content">
        <header className="chat-message__head">
          <span className="chat-message__author">
            {message.mine ? "Vous" : message.author}
          </span>
          <time className="chat-message__time" dateTime={message.createdAt}>
            {formatTime(message.createdAt)}
          </time>
        </header>
        <p className="chat-message__text">{message.text}</p>
      </div>
    </article>
  );
}
