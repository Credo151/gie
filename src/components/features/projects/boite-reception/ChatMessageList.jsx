import React from "react";
import ChatMessage from "./ChatMessage";

export default function ChatMessageList({ messages }) {
  return (
    <div className="chat-message-list">
      {messages.map((msg, i) => (
        <ChatMessage key={msg.id} message={msg} avatarIndex={i} />
      ))}
    </div>
  );
}
