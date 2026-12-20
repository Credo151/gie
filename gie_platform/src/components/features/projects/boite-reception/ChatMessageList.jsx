import React, { useEffect, useRef } from "react";
import ChatMessage from "./ChatMessage";

export default function ChatMessageList({ messages, loading = false }) {
  const endRef = useRef(null);
  const lastId = messages[messages.length - 1]?.id;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [lastId]);

  return (
    <div className="chat-message-list">
      {messages.length === 0 ? (
        <p className="chat-message-list__empty">
          {loading
            ? "Chargement des messages…"
            : "Aucun message. Écrivez le premier : tous les membres du projet le verront."}
        </p>
      ) : (
        messages.map((msg) => <ChatMessage key={msg.id} message={msg} />)
      )}
      <div ref={endRef} />
    </div>
  );
}
