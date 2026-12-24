/**
 * Notifications in-app des administrateurs d'entreprise et du super-admin GIE
 * (même table `notifications` que l'espace employé, lue par utilisateur).
 */

import { COMPANY_ADMIN_ROLES, SUPER_ADMIN } from "../constants/roles.js";
import { many, one, run } from "../db/client.js";

function toIsoUtc(value) {
  const text = String(value || "").trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text)) {
    return `${text.replace(" ", "T")}Z`;
  }
  return text;
}

function mapNotification(row) {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    href: row.href || "",
    read: Boolean(row.read_at),
    createdAt: toIsoUtc(row.created_at),
  };
}

async function activeCompanyAdmins(companyIds) {
  const ids = [...new Set(companyIds.map(Number).filter((id) => id > 0))];
  if (!ids.length) return [];
  return many(
    `SELECT u.id, u.company_id FROM users u
     JOIN companies c ON c.id = u.company_id
     WHERE u.company_id IN (${ids.map(() => "?").join(", ")})
       AND u.role IN (${COMPANY_ADMIN_ROLES.map(() => "?").join(", ")})
       AND COALESCE(u.status, 'active') = 'active'
       AND c.deleted_at IS NULL`,
    [...ids, ...COMPANY_ADMIN_ROLES],
  );
}

async function activeSuperAdmins() {
  return many(
    `SELECT id FROM users WHERE role = ? AND COALESCE(status, 'active') = 'active'`,
    [SUPER_ADMIN],
  );
}

/**
 * Dépose une notification pour les admins des entreprises données et, si demandé, les super-admins.
 * Un admin d'entreprise la reçoit sous sa propre entreprise (la cloche filtre dessus) ;
 * un super-admin sous `companyId`, l'entreprise concernée.
 * Ne lève jamais d'erreur : une notification ratée ne bloque pas l'action métier.
 * @param {{ companyId: number, adminCompanyIds?: number[], superAdmins?: boolean,
 *           title: string, body: string, companyHref?: string, platformHref?: string }} notif
 */
export async function notifierAdministrateurs({
  companyId,
  adminCompanyIds = [],
  superAdmins = false,
  title,
  body,
  companyHref = "",
  platformHref = "",
}) {
  try {
    const companyUsers = await activeCompanyAdmins(adminCompanyIds);
    const platformUsers = superAdmins ? await activeSuperAdmins() : [];
    const dejaNotifies = new Set();
    const destinataires = [
      ...companyUsers.map((u) => ({
        id: u.id,
        companyId: u.company_id,
        href: companyHref,
      })),
      ...platformUsers.map((u) => ({ id: u.id, companyId, href: platformHref })),
    ];
    for (const user of destinataires) {
      if (dejaNotifies.has(user.id)) continue;
      dejaNotifies.add(user.id);
      await run(
        `INSERT INTO notifications (company_id, user_id, title, body, href, created_at)
         VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
        [Number(user.companyId), user.id, title, body, user.href || ""],
      );
    }
    return dejaNotifies.size;
  } catch (err) {
    console.warn(`[notifications] envoi impossible : ${err.message}`);
    return 0;
  }
}

export async function listUserNotifications(userId) {
  const rows = await many(
    `SELECT id, title, body, href, read_at, created_at
     FROM notifications
     WHERE user_id = ?
     ORDER BY created_at DESC, id DESC
     LIMIT 30`,
    [Number(userId)],
  );
  return rows.map(mapNotification);
}

export async function markUserNotificationRead(userId, id) {
  const existing = await one(
    `SELECT id FROM notifications WHERE id = ? AND user_id = ?`,
    [Number(id), Number(userId)],
  );
  if (!existing) {
    const err = new Error("Notification introuvable");
    err.status = 404;
    throw err;
  }
  await run(
    `UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL`,
    [new Date().toISOString(), Number(id), Number(userId)],
  );
  return listUserNotifications(userId);
}

export async function markAllUserNotificationsRead(userId) {
  await run(
    `UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL`,
    [new Date().toISOString(), Number(userId)],
  );
  return listUserNotifications(userId);
}
