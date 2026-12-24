import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  announceProjectActivity,
  getProjectMessages,
  markProjectRead,
  sendProjectMessage,
} from "../../../../services/projectMessagesService";
import ChatComposer from "./ChatComposer";
import ChatHeader from "./ChatHeader";
import ChatMessageList from "./ChatMessageList";

const MESSAGES_REFRESH_MS = 4000;

const ADMIN_CHAT_API = {
  getMessages: getProjectMessages,
  send: sendProjectMessage,
  markRead: markProjectRead,
};

/**
 * Fil d'un projet : charge l'historique, puis interroge l'API pour les nouveaux messages.
 * `api` permet au portail employé de passer par ses propres routes.
 */
export default function ProjectChatPanel({ thread, onActivity, api = ADMIN_CHAT_API }) {
  const { getMessages, send, markRead: markReadApi } = api;
  const threadId = thread?.id ?? null;
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const lastIdRef = useRef(0);

  const markRead = useCallback(
    async (upToId) => {
      if (threadId == null || !upToId) return;
      try {
        await markReadApi(threadId, upToId);
        announceProjectActivity();
        onActivity?.();
      } catch {
        /* le compteur se corrigera au prochain rafraîchissement */
      }
    },
    [threadId, onActivity, markReadApi],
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
        const fresh = await getMessages(threadId, lastIdRef.current);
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
  }, [threadId, markRead, getMessages]);

  const handleSend = async (text) => {
    try {
      const sent = await send(threadId, text);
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
