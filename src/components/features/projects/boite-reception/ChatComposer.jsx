import React, { useState } from "react";
import { IconAttach, IconMic, IconSend, IconSmiley } from "../icons/ProjectUiIcons";

export default function ChatComposer({ onSend }) {
  const [text, setText] = useState("");

  const submit = (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    onSend?.(t);
    setText("");
  };

  return (
    <form className="chat-composer" onSubmit={submit}>
      <div className="chat-composer__inner">
        <input
          type="text"
          className="chat-composer__input"
          placeholder="Tapez quelque chose..."
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="chat-composer__tools">
          <button type="button" className="chat-composer__tool" aria-label="Émojis">
            <IconSmiley />
          </button>
          <button type="button" className="chat-composer__tool" aria-label="Note vocale">
            <IconMic />
          </button>
          <button type="button" className="chat-composer__tool" aria-label="Pièce jointe">
            <IconAttach />
          </button>
        </div>
      </div>
      <button type="submit" className="chat-composer__send" aria-label="Envoyer">
        <IconSend />
      </button>
    </form>
  );
}
