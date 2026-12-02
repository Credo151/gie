/**
 * Notifications in-app (démo + localStorage).
 * Prêt à brancher une API plus tard.
 */

const STORAGE_KEY = "gie_notifications_v1";
const EVENT = "gie:notifications-changed";

/** @typedef {{ id: string, title: string, body: string, createdAt: string, read: boolean, href?: string }} AppNotification */

function emit() {
  window.dispatchEvent(new CustomEvent(EVENT));
}

/** @returns {AppNotification[]} */
function defaultNotifications() {
  const now = Date.now();
  return [
    {
      id: "n1",
      title: "Facture en attente",
      body: "3 factures attendent une validation.",
      createdAt: new Date(now - 12 * 60 * 1000).toISOString(),
      read: false,
      href: "/admin/gestion-factures/factures/gerer",
    },
    {
      id: "n2",
      title: "Stock bas",
      body: "2 produits sont sous le seuil d’alerte.",
      createdAt: new Date(now - 45 * 60 * 1000).toISOString(),
      read: false,
      href: "/admin/gestion-produits/produits",
    },
    {
      id: "n3",
      title: "Congé à valider",
      body: "Une demande de congé RH est en attente.",
      createdAt: new Date(now - 3 * 60 * 60 * 1000).toISOString(),
      read: false,
      href: "/admin/rh/conges",
    },
    {
      id: "n4",
      title: "Synchronisation Quitus",
      body: "Le résumé comptable a été mis à jour.",
      createdAt: new Date(now - 26 * 60 * 60 * 1000).toISOString(),
      read: true,
      href: "/admin/comptabilite/tableau-de-bord",
    },
  ];
}

/** @returns {AppNotification[]} */
export function listNotifications() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = defaultNotifications();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : defaultNotifications();
  } catch {
    return defaultNotifications();
  }
}

function save(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  emit();
}

export function getUnreadCount() {
  return listNotifications().filter((n) => !n.read).length;
}

export function markAsRead(id) {
  const next = listNotifications().map((n) =>
    n.id === id ? { ...n, read: true } : n,
  );
  save(next);
  return next;
}

export function markAllAsRead() {
  const next = listNotifications().map((n) => ({ ...n, read: true }));
  save(next);
  return next;
}

export function subscribeNotifications(callback) {
  const handler = () => callback(listNotifications());
  window.addEventListener(EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

export { EVENT as NOTIFICATIONS_EVENT };
