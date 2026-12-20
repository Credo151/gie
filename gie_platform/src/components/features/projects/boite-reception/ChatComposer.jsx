import React, { useState } from "react";
import { IconSend } from "../icons/ProjectUiIcons";

export default function ChatComposer({ onSend, disabled = false }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t || sending || disabled) return;
    setSending(true);
    try {
      await onSend?.(t);
      setText("");
    } finally {
      setSending(false);
    }
  };

  return (
    <form className="chat-composer" onSubmit={submit}>
      <div className="chat-composer__inner">
        <input
          type="text"
          className="chat-composer__input"
          placeholder="Tapez quelque chose..."
          value={text}
          maxLength={4000}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      <button
        type="submit"
        className="chat-composer__send"
        aria-label="Envoyer"
        disabled={disabled || sending || !text.trim()}
      >
        <IconSend />
      </button>
    </form>
  );
}
