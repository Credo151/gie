import React, { useState } from "react";
import ChatComposer from "./ChatComposer";
import ChatHeader from "./ChatHeader";
import ChatMessageList from "./ChatMessageList";

export default function ProjectChatPanel({ thread, messages, onSendMessage }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [localMessages, setLocalMessages] = useState(messages);

  const handleSend = (text) => {
    const newMsg = {
      id: `local-${Date.now()}`,
      author: "Vous",
      time: new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
      text,
      attachments: [],
    };
    setLocalMessages((prev) => [...prev, newMsg]);
    onSendMessage?.(text);
  };

  return (
    <section className="project-chat">
      <ChatHeader
        threadName={thread.name}
        menuOpen={menuOpen}
        onMenuOpenChange={setMenuOpen}
      />
      <ChatMessageList messages={localMessages} />
      <ChatComposer onSend={handleSend} />
    </section>
  );
}
