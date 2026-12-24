import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PROJECT_ACTIVITY_EVENT } from "../../../../services/projectMessagesService";

const UNREAD_REFRESH_MS = 15000;

/**
 * Tableau d'un projet : marque ses nouveautés comme lues à l'ouverture, ouvre la boîte
 * de réception quand on arrive d'une notification (`?inbox=1`) et suit les messages non lus.
 */
export default function useProjectInbox(projectId, { getThreads, markActivityRead }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [inboxOpen, setInboxOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const wantsInbox = searchParams.get("inbox") === "1";

  useEffect(() => {
    if (!wantsInbox) return;
    setInboxOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete("inbox");
    setSearchParams(next, { replace: true });
  }, [wantsInbox, searchParams, setSearchParams]);

  useEffect(() => {
    if (projectId == null || projectId === "") return;
    markActivityRead(projectId).catch(() => {});
  }, [projectId, markActivityRead]);

  const refreshUnread = useCallback(async () => {
    if (projectId == null || projectId === "") return;
    try {
      const threads = await getThreads();
      const thread = threads.find((t) => String(t.id) === String(projectId));
      setUnread(Number(thread?.unread) || 0);
    } catch {
      /* compteur best-effort */
    }
  }, [projectId, getThreads]);

  useEffect(() => {
    refreshUnread();
    const timer = window.setInterval(refreshUnread, UNREAD_REFRESH_MS);
    window.addEventListener(PROJECT_ACTIVITY_EVENT, refreshUnread);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(PROJECT_ACTIVITY_EVENT, refreshUnread);
    };
  }, [refreshUnread]);

  const closeInbox = useCallback(() => {
    setInboxOpen(false);
    refreshUnread();
    if (projectId != null) markActivityRead(projectId).catch(() => {});
  }, [refreshUnread, projectId, markActivityRead]);

  return { inboxOpen, openInbox: () => setInboxOpen(true), closeInbox, unread };
}
