import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { PROJECT_ACTIVITY_EVENT } from "../../../services/projectMessagesService";

const POLL_MS = 30000;

/** Nombre de nouveautés projets non lues, prêt pour un badge de menu (null si aucune). */
export default function useProjectActivityBadge(fetchUnread, enabled = true) {
  const location = useLocation();
  const [count, setCount] = useState(0);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setCount(0);
      return;
    }
    try {
      const { total } = await fetchUnread();
      setCount(Number(total) || 0);
    } catch {
      /* badge best-effort */
    }
  }, [enabled, fetchUnread]);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, POLL_MS);
    window.addEventListener(PROJECT_ACTIVITY_EVENT, refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(PROJECT_ACTIVITY_EVENT, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh, location.pathname]);

  if (count <= 0) return null;
  return count > 99 ? "99+" : String(count);
}
