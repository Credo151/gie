import React, { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCheck } from "lucide-react";
import {
  listNotifications,
  markAllAsRead,
  markAsRead,
} from "../../services/notificationsService";
import { useLanguage } from "../../i18n/LanguageContext";

function formatRelative(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "À l’instant";
  if (mins < 60) return `Il y a ${mins} min`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `Il y a ${hours} h`;
  const days = Math.round(hours / 24);
  return `Il y a ${days} j`;
}

export default function NotificationsPanel({
  open,
  onClose,
  items,
  onChange,
  onMarkRead,
  onMarkAll,
}) {
  const panelRef = useRef(null);
  const navigate = useNavigate();
  const { tr } = useLanguage();
  const list = items ?? listNotifications();
  const unread = list.filter((n) => !n.read).length;

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    const onDoc = (e) => {
      if (panelRef.current?.contains(e.target)) return;
      if (e.target.closest?.(".topbar-icon-btn--notif")) return;
      onClose?.();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDoc);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDoc);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleOpen = async (n) => {
    try {
      const next = onMarkRead ? await onMarkRead(n) : markAsRead(n.id);
      onChange?.(next);
    } catch {
      /* La cloche se resynchronise au prochain chargement. */
    }
    onClose?.();
    if (n.href) navigate(n.href);
  };

  const handleMarkAll = async () => {
    try {
      const next = onMarkAll ? await onMarkAll() : markAllAsRead();
      onChange?.(next);
    } catch {
      /* La cloche se resynchronise au prochain chargement. */
    }
  };

  return (
    <div
      ref={panelRef}
      className="notif-panel"
      role="dialog"
      aria-label={tr("Notifications")}
    >
      <div className="notif-panel__head">
        <div>
          <p className="notif-panel__title">{tr("Notifications")}</p>
          <p className="notif-panel__meta">
            {unread > 0
              ? tr(`${unread} non lue${unread > 1 ? "s" : ""}`)
              : tr("Tout est à jour")}
          </p>
        </div>
        {unread > 0 ? (
          <button
            type="button"
            className="notif-panel__mark-all"
            onClick={handleMarkAll}
          >
            <CheckCheck size={14} aria-hidden />
            {tr("Tout lire")}
          </button>
        ) : null}
      </div>

      <ul className="notif-panel__list">
        {list.length === 0 ? (
          <li className="notif-panel__empty">{tr("Aucune activité")}</li>
        ) : (
          list.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                className={`notif-panel__item${n.read ? "" : " is-unread"}`}
                onClick={() => handleOpen(n)}
              >
                <span className="notif-panel__item-title">{tr(n.title)}</span>
                <span className="notif-panel__item-body">{tr(n.body)}</span>
                <span className="notif-panel__item-time">
                  {tr(formatRelative(n.createdAt))}
                </span>
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
