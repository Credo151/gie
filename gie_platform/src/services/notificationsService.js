/**
 * Notifications in-app (par entreprise) + localStorage.
 * Liste vide = état légitime — pas de seed démo cross-tenant.
 * Prêt à brancher une API plus tard.
 */

import authService from "./authService";

const STORAGE_PREFIX = "gie_notifications_v1_";
/** Ancienne clé globale (seed démo K-POLYGONE) — ne plus l’utiliser. */
const LEGACY_STORAGE_KEY = "gie_notifications_v1";
const EVENT = "gie:notifications-changed";

/** @typedef {{ id: string, title: string, body: string, createdAt: string, read: boolean, href?: string }} AppNotification */

function emit() {
  window.dispatchEvent(new CustomEvent(EVENT));
}

function currentCompanyId() {
  const id = authService.getUser()?.companyId;
  return id == null || id === "" ? "" : String(id);
}

function storageKey(companyId = currentCompanyId()) {
  return `${STORAGE_PREFIX}${companyId || "anon"}`;
}

/** @returns {AppNotification[]} */
export function listNotifications() {
  try {
    // Nettoyage one-shot de l’ancien seed global (Facture / Stock / Congé…).
    if (localStorage.getItem(LEGACY_STORAGE_KEY)) {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    }
    const raw = localStorage.getItem(storageKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function save(list) {
  localStorage.setItem(storageKey(), JSON.stringify(list));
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
