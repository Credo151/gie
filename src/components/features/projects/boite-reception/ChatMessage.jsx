import React from "react";

const AVATAR_URLS = [
  "https://i.pravatar.cc/80?img=12",
  "https://i.pravatar.cc/80?img=32",
  "https://i.pravatar.cc/80?img=45",
];

export default function ChatMessage({ message, avatarIndex = 0 }) {
  return (
    <article className="chat-message">
      <img
        className="chat-message__avatar"
        src={AVATAR_URLS[avatarIndex % AVATAR_URLS.length]}
        alt=""
      />
      <div className="chat-message__content">
        <header className="chat-message__head">
          <span className="chat-message__author">{message.author}</span>
          <span className="chat-message__time">{message.time}</span>
        </header>
        <p className="chat-message__text">{message.text}</p>
        {message.attachments?.length > 0 ? (
          <div className="chat-message__attachments">
            {message.attachments.map((att) => (
              <img key={att.id} src={att.url} alt={att.label} className="chat-message__img" />
            ))}
          </div>
        ) : null}
      </div>
    </article>
  );
}
