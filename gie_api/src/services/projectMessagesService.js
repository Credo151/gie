import { many, one, run } from "../db/client.js";

const MAX_BODY = 4000;
const PAGE_SIZE = 200;
const PREVIEW_LENGTH = 90;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/** Date UTC en ISO, que la base renvoie une chaîne SQLite ou un Date Postgres. */
function toIso(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const text = String(value);
  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(text)) return new Date(text).toISOString();
  return new Date(`${text.replace(" ", "T")}Z`).toISOString();
}

function mapMessage(row, userId) {
  return {
    id: Number(row.id),
    projectId: Number(row.project_id),
    authorId: Number(row.author_user_id),
    author: row.author_name || "Utilisateur",
    text: row.body || "",
    createdAt: toIso(row.created_at),
    mine: Number(row.author_user_id) === Number(userId),
  };
}

async function requireProject(projectId, companyId) {
  const project = await one(
    `SELECT id, name, status, members_json FROM projects
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [Number(projectId), companyId],
  );
  if (!project) throw httpError(404, "Projet introuvable");
  return project;
}

function memberCount(raw) {
  try {
    const list = JSON.parse(raw || "[]");
    return Array.isArray(list) ? list.length : 0;
  } catch {
    return 0;
  }
}

/** Un fil par projet : dernier message et nombre de messages non lus pour l'utilisateur. */
export async function listThreads(companyId, userId) {
  const projects = await many(
    `SELECT id, name, status, members_json FROM projects
     WHERE company_id = ? AND deleted_at IS NULL`,
    [companyId],
  );
  if (projects.length === 0) return [];

  const lasts = await many(
    `SELECT * FROM project_messages
     WHERE id IN (
       SELECT MAX(id) FROM project_messages WHERE company_id = ? GROUP BY project_id
     )`,
    [companyId],
  );
  const unreadRows = await many(
    `SELECT m.project_id AS project_id, COUNT(*) AS n
     FROM project_messages m
     LEFT JOIN project_message_reads r
       ON r.project_id = m.project_id AND r.user_id = ?
     WHERE m.company_id = ? AND m.author_user_id <> ?
       AND m.id > COALESCE(r.last_read_id, 0)
     GROUP BY m.project_id`,
    [userId, companyId, userId],
  );

  const lastByProject = new Map(lasts.map((m) => [Number(m.project_id), m]));
  const unreadByProject = new Map(
    unreadRows.map((r) => [Number(r.project_id), Number(r.n) || 0]),
  );

  return projects
    .map((p) => {
      const last = lastByProject.get(Number(p.id));
      const preview = last
        ? `${last.author_name} : ${String(last.body).replace(/\s+/g, " ").slice(0, PREVIEW_LENGTH)}`
        : "";
      return {
        id: Number(p.id),
        name: p.name,
        status: p.status,
        closed: p.status === "Terminé",
        members: memberCount(p.members_json),
        unread: unreadByProject.get(Number(p.id)) || 0,
        preview,
        lastAt: last ? toIso(last.created_at) : null,
        lastId: last ? Number(last.id) : 0,
      };
    })
    .sort((a, b) => {
      if (a.lastAt && b.lastAt) return b.lastAt.localeCompare(a.lastAt);
      if (a.lastAt) return -1;
      if (b.lastAt) return 1;
      return b.id - a.id;
    });
}

/** Derniers messages du projet, ou seulement ceux postérieurs à `afterId`. */
export async function listMessages(projectId, companyId, userId, { afterId = 0 } = {}) {
  await requireProject(projectId, companyId);
  const after = Number(afterId) || 0;
  const rows = after
    ? await many(
        `SELECT * FROM project_messages
         WHERE project_id = ? AND id > ? ORDER BY id ASC LIMIT ${PAGE_SIZE}`,
        [Number(projectId), after],
      )
    : await many(
        `SELECT * FROM (
           SELECT * FROM project_messages
           WHERE project_id = ? ORDER BY id DESC LIMIT ${PAGE_SIZE}
         ) AS recent ORDER BY id ASC`,
        [Number(projectId)],
      );
  return rows.map((row) => mapMessage(row, userId));
}

export async function postMessage(projectId, companyId, user, body) {
  const project = await requireProject(projectId, companyId);
  const text = String(body ?? "").trim();
  if (!text) throw httpError(400, "Le message est vide");
  if (text.length > MAX_BODY) {
    throw httpError(400, `Le message dépasse ${MAX_BODY} caractères`);
  }

  const account = await one(`SELECT full_name, username FROM users WHERE id = ?`, [
    Number(user.sub),
  ]);
  const author = account?.full_name || account?.username || user.username || "Utilisateur";

  const { id } = await run(
    `INSERT INTO project_messages (project_id, company_id, author_user_id, author_name, body)
     VALUES (?, ?, ?, ?, ?)`,
    [Number(project.id), companyId, Number(user.sub), author, text],
  );
  await markRead(project.id, companyId, user.sub, id);

  const row = await one(`SELECT * FROM project_messages WHERE id = ?`, [id]);
  return mapMessage(row, user.sub);
}

/** Marque comme lus les messages jusqu'à `upToId` (le dernier du fil par défaut). */
export async function markRead(projectId, companyId, userId, upToId = null) {
  await requireProject(projectId, companyId);
  let target = Number(upToId);
  if (!Number.isFinite(target) || target <= 0) {
    const last = await one(
      `SELECT MAX(id) AS id FROM project_messages WHERE project_id = ?`,
      [Number(projectId)],
    );
    target = Number(last?.id) || 0;
  }
  const current = await one(
    `SELECT last_read_id FROM project_message_reads WHERE project_id = ? AND user_id = ?`,
    [Number(projectId), Number(userId)],
  );
  if (!current) {
    await run(
      `INSERT INTO project_message_reads (project_id, user_id, last_read_id) VALUES (?, ?, ?)`,
      [Number(projectId), Number(userId), target],
    );
  } else if (target > Number(current.last_read_id)) {
    await run(
      `UPDATE project_message_reads SET last_read_id = ? WHERE project_id = ? AND user_id = ?`,
      [target, Number(projectId), Number(userId)],
    );
  }
  return { projectId: Number(projectId), lastReadId: Math.max(target, Number(current?.last_read_id) || 0) };
}
