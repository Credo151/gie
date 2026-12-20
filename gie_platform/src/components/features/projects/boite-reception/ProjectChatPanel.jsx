import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  getProjectMessages,
  markProjectRead,
  sendProjectMessage,
} from "../../../../services/projectMessagesService";
import ChatComposer from "./ChatComposer";
import ChatHeader from "./ChatHeader";
import ChatMessageList from "./ChatMessageList";

const MESSAGES_REFRESH_MS = 4000;

/** Fil d'un projet : charge l'historique, puis interroge l'API pour les nouveaux messages. */
export default function ProjectChatPanel({ thread, onActivity }) {
  const threadId = thread?.id ?? null;
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const lastIdRef = useRef(0);

  const markRead = useCallback(
    async (upToId) => {
      if (threadId == null || !upToId) return;
      try {
        await markProjectRead(threadId, upToId);
        onActivity?.();
      } catch {
        /* le compteur se corrigera au prochain rafraîchissement */
      }
    },
    [threadId, onActivity],
  );

  useEffect(() => {
    setMessages([]);
    setError("");
    lastIdRef.current = 0;
    if (threadId == null) return undefined;

    let cancelled = false;
    setLoading(true);

    const refresh = async () => {
      try {
        const fresh = await getProjectMessages(threadId, lastIdRef.current);
        if (cancelled) return;
        setError("");
        if (fresh.length > 0) {
          lastIdRef.current = fresh[fresh.length - 1].id;
          setMessages((prev) => {
            const known = new Set(prev.map((m) => m.id));
            return [...prev, ...fresh.filter((m) => !known.has(m.id))];
          });
          markRead(lastIdRef.current);
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    refresh();
    const timer = setInterval(refresh, MESSAGES_REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [threadId, markRead]);

  const handleSend = async (text) => {
    try {
      const sent = await sendProjectMessage(threadId, text);
      setError("");
      lastIdRef.current = Math.max(lastIdRef.current, sent.id);
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      onActivity?.();
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  if (!thread) {
    return (
      <section className="project-chat">
        <p className="chat-message-list__empty chat-message-list__empty--center">
          Sélectionnez un projet pour ouvrir sa discussion.
        </p>
      </section>
    );
  }

  return (
    <section className="project-chat">
      <ChatHeader threadName={thread.name} members={thread.members} />
      <ChatMessageList messages={messages} loading={loading} />
      {error ? <p className="project-chat__error">{error}</p> : null}
      <ChatComposer onSend={handleSend} />
    </section>
  );
}
