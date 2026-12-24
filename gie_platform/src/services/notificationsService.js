/**
 * Notifications in-app (par entreprise) + localStorage.
 * Liste vide = état légitime — pas de seed démo cross-tenant.
 * Portail super-admin : clé « platform » + sync des demandes en attente.
 */

import authService from "./authService";
import { ADMIN_BASE, MODULE_LABELS, RH_BASE } from "../constants/routes";
import { PLATFORM_STAFF_ROLES } from "../constants/platformRoles";

const STORAGE_PREFIX = "gie_notifications_v1_";
/** Ancienne clé globale (seed démo K-POLYGONE) — ne plus l’utiliser. */
const LEGACY_STORAGE_KEY = "gie_notifications_v1";
const EVENT = "gie:notifications-changed";
const PLATFORM_SCOPE = "platform";
const PENDING_DEMANDES_NOTIF_ID = "platform-pending-demandes";
const PENDING_CONGES_NOTIF_ID = "rh-pending-conges";

/** @typedef {{ id: string, title: string, body: string, createdAt: string, read: boolean, href?: string }} AppNotification */

function emit() {
  window.dispatchEvent(new CustomEvent(EVENT));
}

function isPlatformStaffUser(user = authService.getUser()) {
  return Boolean(user?.role && PLATFORM_STAFF_ROLES.includes(user.role));
}

function currentCompanyId() {
  const id = authService.getUser()?.companyId;
  return id == null || id === "" ? "" : String(id);
}

function storageKey(companyId = currentCompanyId()) {
  if (isPlatformStaffUser()) {
    return `${STORAGE_PREFIX}${PLATFORM_SCOPE}`;
  }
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

/**
 * Met à jour la cloche topbar super-admin selon le nombre de demandes pending.
 * @param {number} pendingCount
 */
export function syncPlatformApplicationNotifications(pendingCount) {
  if (!isPlatformStaffUser()) return listNotifications();

  const count = Math.max(0, Number(pendingCount) || 0);
  const current = listNotifications().filter(
    (n) => n.id !== PENDING_DEMANDES_NOTIF_ID,
  );

  if (count <= 0) {
    save(current);
    return current;
  }

  const existing = listNotifications().find(
    (n) => n.id === PENDING_DEMANDES_NOTIF_ID,
  );
  const nextItem = {
    id: PENDING_DEMANDES_NOTIF_ID,
    title:
      count === 1
        ? "1 demande en attente"
        : `${count} demandes en attente`,
    body:
      count === 1
        ? "Un nouveau dossier d’inscription attend votre examen."
        : "Des dossiers d’inscription attendent votre examen.",
    createdAt: existing?.createdAt || new Date().toISOString(),
    read: false,
    href: `${ADMIN_BASE}/demandes`,
  };

  save([nextItem, ...current]);
  return [nextItem, ...current];
}

/**
 * Ajoute à la cloche super-admin une notification par ajout de modules reçu de Quitus.
 * Une notification déjà connue garde son état « lu ».
 * @param {{ companyId: number, companyName: string, grantedAt: string, modules: string[] }[]} merges
 */
export function syncPlatformQuitusModuleNotifications(merges) {
  if (!isPlatformStaffUser() || !Array.isArray(merges) || merges.length === 0) {
    return listNotifications();
  }
  const current = listNotifications();
  const connus = new Set(current.map((n) => n.id));
  const nouvelles = merges
    .map((merge) => ({
      id: `quitus-modules-${merge.companyId}-${merge.grantedAt}`,
      title: "Modules ajoutés via Quitus",
      body: `${merge.companyName} : + ${(merge.modules || [])
        .map((key) => MODULE_LABELS[key] || key)
        .join(", ")}`,
      createdAt: merge.grantedAt || new Date().toISOString(),
      read: false,
      href: `${ADMIN_BASE}/entreprises/${merge.companyId}`,
    }))
    .filter((n) => !connus.has(n.id));
  if (nouvelles.length === 0) return current;
  const next = [...nouvelles, ...current];
  save(next);
  return next;
}

/**
 * Met à jour la cloche entreprise selon les demandes de congé encore en attente.
 * @param {number} pendingCount
 */
export function syncPendingCongesNotifications(pendingCount) {
  if (isPlatformStaffUser()) return listNotifications();

  const count = Math.max(0, Number(pendingCount) || 0);
  const current = listNotifications().filter((n) => n.id !== PENDING_CONGES_NOTIF_ID);

  if (count <= 0) {
    save(current);
    return current;
  }

  const existing = listNotifications().find((n) => n.id === PENDING_CONGES_NOTIF_ID);
  const nextItem = {
    id: PENDING_CONGES_NOTIF_ID,
    title: count === 1 ? "1 demande de congé en attente" : `${count} demandes de congé en attente`,
    body:
      count === 1
        ? "Une demande de congé attend une décision."
        : "Des demandes de congé attendent une décision.",
    createdAt: existing?.createdAt || new Date().toISOString(),
    read: false,
    href: `${RH_BASE}/conges`,
  };

  save([nextItem, ...current]);
  return [nextItem, ...current];
}

export { EVENT as NOTIFICATIONS_EVENT };
