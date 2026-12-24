import { COMPANY_ADMIN_ROLES, COMPANY_STAFF_ROLES } from "../constants/roles.js";
import { many, one, run } from "../db/client.js";

/*
 * Activité des projets → notifications (cloche) et badge du module Projets.
 * Une notification projet se reconnaît à son lien : /admin/gestion-projets/{id}
 * (comptes administration) ou /mon-espace/projets/{id} (comptes employé).
 */

const ADMIN_PREFIX = "/admin/gestion-projets/";
const EMPLOYEE_PREFIX = "/mon-espace/projets/";
const BODY_MAX = 160;

function projectHref(role, projectId, { inbox = false } = {}) {
  const base = COMPANY_STAFF_ROLES.includes(role) ? ADMIN_PREFIX : EMPLOYEE_PREFIX;
  return `${base}${projectId}${inbox ? "?inbox=1" : ""}`;
}

function parseMembers(raw) {
  try {
    const list = JSON.parse(raw || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/**
 * Destinataires : comptes liés aux membres, participants de la discussion
 * et administrateurs de l'entreprise — sans l'auteur de l'action.
 */
async function resolveRecipients(companyId, project, actorUserId, excludeEmployeIds = []) {
  const excluded = new Set(excludeEmployeIds.map(String));
  const memberIds = parseMembers(project.members_json)
    .map((m) => String(m?.employeId || ""))
    .filter((id) => id && !excluded.has(id));
  const participants = await many(
    `SELECT DISTINCT author_user_id AS id FROM project_messages WHERE project_id = ?`,
    [Number(project.id)],
  );
  const participantIds = new Set(participants.map((r) => Number(r.id)));
  const users = await many(
    `SELECT id, role, employee_id FROM users WHERE company_id = ? AND status = 'active'`,
    [companyId],
  );
  return users.filter((u) => {
    if (Number(u.id) === Number(actorUserId)) return false;
    if (u.employee_id != null && memberIds.includes(String(u.employee_id))) return true;
    if (participantIds.has(Number(u.id))) return true;
    return COMPANY_ADMIN_ROLES.includes(u.role);
  });
}

/**
 * Enregistre une activité sur un projet. Pour un même fil (même titre, même lien),
 * une notification non lue est mise à jour au lieu d'être dupliquée.
 * @param {{ actorUserId?: number, title: string, body: string, inbox?: boolean, excludeEmployeIds?: string[] }} activity
 */
export async function notifyProjectActivity(companyId, projectId, activity) {
  try {
    const project = await one(
      `SELECT id, name, members_json FROM projects WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
      [Number(projectId), companyId],
    );
    if (!project) return;
    const recipients = await resolveRecipients(
      companyId,
      project,
      activity.actorUserId,
      activity.excludeEmployeIds,
    );
    const title = `${activity.title} — ${project.name}`;
    const body = String(activity.body || "").replace(/\s+/g, " ").trim().slice(0, BODY_MAX);
    const now = new Date().toISOString();

    for (const user of recipients) {
      const href = projectHref(user.role, project.id, { inbox: activity.inbox });
      const pending = await one(
        `SELECT id FROM notifications
         WHERE company_id = ? AND user_id = ? AND href = ? AND title = ? AND read_at IS NULL
         ORDER BY id DESC LIMIT 1`,
        [companyId, user.id, href, title],
      );
      if (pending) {
        await run(`UPDATE notifications SET body = ?, created_at = ? WHERE id = ?`, [
          body,
          now,
          pending.id,
        ]);
      } else {
        await run(
          `INSERT INTO notifications (company_id, user_id, title, body, href, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [companyId, user.id, title, body, href, now],
        );
      }
    }
  } catch (err) {
    console.error("Notification activité projet :", err.message);
  }
}

/** Nouveau message dans la discussion : une notification par fil, mise à jour tant qu'elle n'est pas lue. */
export function notifyNewProjectMessage(companyId, projectId, message) {
  return notifyProjectActivity(companyId, projectId, {
    actorUserId: message.authorId,
    title: "Nouveau message",
    body: `${message.author} : ${message.text}`,
    inbox: true,
  });
}

const COLUMN_LABELS = { todo: "À faire", doing: "En cours", done: "Terminé" };

function columnLabel(project, key) {
  return project?.columnTitles?.[key] || COLUMN_LABELS[key] || key;
}

/** Résumé lisible d'une modification de tâche, ou null si rien de visible n'a changé. */
export function describeTaskChange(project, before, after) {
  if (!before || !after) return null;
  if (before.columnKey !== after.columnKey) {
    return {
      title: "Tâche déplacée",
      body: `« ${after.title} » : ${columnLabel(project, before.columnKey)} → ${columnLabel(project, after.columnKey)}`,
    };
  }
  const changes = [];
  if (before.title !== after.title) changes.push("titre");
  if (before.description !== after.description) changes.push("description");
  if (before.priority !== after.priority) changes.push(`priorité ${after.priority}`);
  if (before.deadlineLine !== after.deadlineLine) changes.push("échéance");
  if (JSON.stringify(before.tags) !== JSON.stringify(after.tags)) changes.push("étiquettes");
  if (JSON.stringify(before.attachment) !== JSON.stringify(after.attachment)) changes.push("pièce jointe");
  const checklistChanged = JSON.stringify(before.checklist) !== JSON.stringify(after.checklist);
  if (!changes.length && checklistChanged) {
    const total = after.checklist.length;
    const done = after.checklist.filter((c) => c && typeof c === "object" && c.done).length;
    return { title: "Check-list mise à jour", body: `« ${after.title} » : ${done}/${total} élément(s) fait(s)` };
  }
  if (checklistChanged) changes.push("check-list");
  if (!changes.length) return null;
  return { title: "Tâche modifiée", body: `« ${after.title} » : ${changes.join(", ")}` };
}

/** Résumé lisible d'une modification de projet, ou null si rien de visible n'a changé. */
export function describeProjectChange(before, after) {
  if (!before || !after) return null;
  if (before.locked !== after.locked) {
    return {
      title: after.locked ? "Projet verrouillé" : "Projet déverrouillé",
      body: after.locked
        ? "Les tâches sont en lecture seule ; la discussion reste ouverte."
        : "Les tâches peuvent de nouveau être modifiées.",
    };
  }
  const changes = [];
  if (before.name !== after.name) changes.push(`nom « ${after.name} »`);
  if (before.status !== after.status) changes.push(`statut ${after.status}`);
  if (before.startDate !== after.startDate || before.deadline !== after.deadline) changes.push("dates");
  if (before.desc !== after.desc) changes.push("description");
  if (before.nextSessionAt !== after.nextSessionAt && after.nextSessionAt) {
    changes.push(`séance ${after.nextSessionAt}`);
  }
  const ids = (list) => (list || []).map((m) => `${m.employeId || m.name}:${m.role}`).sort().join("|");
  if (ids(before.members) !== ids(after.members)) changes.push("équipe");
  if (
    JSON.stringify(before.columnTitles) !== JSON.stringify(after.columnTitles) ||
    JSON.stringify(before.archivedColumns) !== JSON.stringify(after.archivedColumns)
  ) {
    changes.push("colonnes");
  }
  if (before.coverUrl !== after.coverUrl || before.cover !== after.cover) changes.push("image");
  if (!changes.length) return null;
  return { title: "Projet modifié", body: `Modifications : ${changes.join(", ")}` };
}

const UNREAD_WHERE = `user_id = ? AND company_id = ? AND read_at IS NULL
  AND (href LIKE '${ADMIN_PREFIX}%' OR href LIKE '${EMPLOYEE_PREFIX}%')`;

function projectIdFromHref(href) {
  const match = /\/(?:admin\/gestion-projets|mon-espace\/projets)\/(\d+)/.exec(href || "");
  return match ? Number(match[1]) : null;
}

/** Nouveautés projets non lues : total et détail par projet. */
export async function getUnreadProjectActivity(companyId, userId) {
  const rows = await many(`SELECT href FROM notifications WHERE ${UNREAD_WHERE}`, [
    Number(userId),
    Number(companyId),
  ]);
  const byProject = {};
  for (const row of rows) {
    const id = projectIdFromHref(row.href);
    if (id) byProject[id] = (byProject[id] || 0) + 1;
  }
  return { total: rows.length, byProject };
}

/** Marque lues les notifications d'un projet (à l'ouverture du tableau ou de la discussion). */
export async function markProjectActivityRead(companyId, userId, projectId) {
  const id = Number(projectId);
  await run(
    `UPDATE notifications SET read_at = ?
     WHERE ${UNREAD_WHERE}
       AND (href = ? OR href = ? OR href LIKE ? OR href LIKE ?)`,
    [
      new Date().toISOString(),
      Number(userId),
      Number(companyId),
      `${ADMIN_PREFIX}${id}`,
      `${EMPLOYEE_PREFIX}${id}`,
      `${ADMIN_PREFIX}${id}?%`,
      `${EMPLOYEE_PREFIX}${id}?%`,
    ],
  );
  return getUnreadProjectActivity(companyId, userId);
}
