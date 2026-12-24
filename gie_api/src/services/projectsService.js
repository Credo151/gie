import { many, one, run, tx } from "../db/client.js";
import { notifyAddedToProject } from "./employeeNotificationsService.js";

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

const STATUSES = new Set(["Actif", "En attente", "Terminé"]);
const DATE_MIN = "2000-01-01";
const DATE_MAX = "2100-12-31";
const DATE_KEYS = ["startDate", "start_date", "deadline", "endDate"];

function isValidIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) return false;
  return value >= DATE_MIN && value <= DATE_MAX;
}

function assertValidProjectDates({ startDate, deadline }) {
  if (startDate && !isValidIsoDate(startDate)) {
    throw httpError(400, "Date de début invalide (format AAAA-MM-JJ, entre 2000 et 2100).");
  }
  if (deadline && !isValidIsoDate(deadline)) {
    throw httpError(400, "Date de fin invalide (format AAAA-MM-JJ, entre 2000 et 2100).");
  }
  if (startDate && deadline && deadline < startDate) {
    throw httpError(400, "La date de fin ne peut pas être antérieure à la date de début.");
  }
}
const PRIORITIES = new Set(["Élevé", "Moyen", "Faible"]);
const COLUMNS = new Set(["todo", "doing", "done"]);

function parseJson(raw, fallback) {
  if (raw == null || raw === "") return fallback;
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function assertNotLocked(project) {
  if (project?.locked) {
    throw httpError(403, "Ce projet est verrouillé. Déverrouillez-le pour le modifier.");
  }
}

export function mapTaskRow(row) {
  if (!row) return null;
  const tags = parseJson(row.tags_json, []);
  const checklist = parseJson(row.checklist_json, []);
  const attachment = parseJson(row.attachment_json, null);
  return {
    id: row.id,
    projectId: row.project_id,
    columnKey: COLUMNS.has(row.column_key) ? row.column_key : "todo",
    sortOrder: Number(row.sort_order) || 0,
    priority: PRIORITIES.has(row.priority) ? row.priority : "Moyen",
    title: row.title || "",
    description: row.description || "",
    deadlineLine: row.deadline_line || "",
    commentsCount: Number(row.comments_count) || 0,
    filesCount: Number(row.files_count) || 0,
    visibleAvatars: Number(row.visible_avatars) || 0,
    extraAvatars: Number(row.extra_avatars) || 0,
    tags: Array.isArray(tags) ? tags : [],
    checklist: Array.isArray(checklist) ? checklist : [],
    attachment:
      attachment && typeof attachment === "object" ? attachment : null,
  };
}

export function mapProjectRow(row, tasks = null) {
  if (!row) return null;
  const members = parseJson(row.members_json, []);
  const columnTitles = parseJson(row.column_titles_json, {});
  const archivedColumns = parseJson(row.archived_columns_json, []);
  const project = {
    id: row.id,
    name: row.name || "",
    status: STATUSES.has(row.status) ? row.status : "Actif",
    startDate: row.start_date || "",
    deadline: row.deadline || "",
    cover: Number(row.cover_index) || 0,
    coverUrl: row.cover_url || "",
    comments: Number(row.comments_count) || 0,
    extraMembers: Number(row.extra_members) || 0,
    visibleMembers: Number(row.visible_members) || 0,
    desc: row.description || "",
    members: Array.isArray(members) ? members : [],
    locked: Boolean(row.locked),
    columnTitles:
      columnTitles && typeof columnTitles === "object" ? columnTitles : {},
    archivedColumns: Array.isArray(archivedColumns) ? archivedColumns : [],
    nextSessionAt: row.next_session_at || "",
  };
  if (tasks) project.tasks = tasks.map(mapTaskRow);
  return project;
}

export async function listProjects(companyId) {
  const rows = await many(
    `SELECT * FROM projects
     WHERE company_id = ? AND deleted_at IS NULL
     ORDER BY id DESC`,
    [companyId],
  );
  return rows.map((r) => mapProjectRow(r));
}

async function listTasksForProject(projectId) {
  return many(
    `SELECT * FROM project_tasks
     WHERE project_id = ? AND deleted_at IS NULL
     ORDER BY
       CASE column_key WHEN 'todo' THEN 1 WHEN 'doing' THEN 2 WHEN 'done' THEN 3 ELSE 4 END,
       sort_order ASC, id ASC`,
    [projectId],
  );
}

export async function getProjectById(id, companyId) {
  const row = await one(
    `SELECT * FROM projects
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [Number(id), companyId],
  );
  if (!row) return null;
  const tasks = await listTasksForProject(row.id);
  return mapProjectRow(row, tasks);
}

function isMember(project, employeId) {
  const key = String(employeId);
  return (project?.members || []).some((m) => m.employeId && m.employeId === key);
}

/** Fiches employé présentes dans `next` mais pas dans `previous`. */
export function addedMemberEmployeIds(previous = [], next = []) {
  const before = new Set(previous.map((m) => m.employeId).filter(Boolean));
  return [...new Set(next.map((m) => m.employeId).filter((id) => id && !before.has(id)))];
}

/** Projets dont l'employé est membre, avec l'avancement des tâches. */
export async function listProjectsForEmploye(companyId, employeId) {
  const projects = (await listProjects(companyId)).filter((p) => isMember(p, employeId));
  if (!projects.length) return [];
  const counts = await many(
    `SELECT t.project_id AS project_id, t.column_key AS column_key, COUNT(*) AS n
     FROM project_tasks t
     INNER JOIN projects p ON p.id = t.project_id
     WHERE p.company_id = ? AND t.deleted_at IS NULL
     GROUP BY t.project_id, t.column_key`,
    [companyId],
  );
  return projects.map((p) => {
    const rows = counts.filter((r) => Number(r.project_id) === Number(p.id));
    const total = rows.reduce((sum, r) => sum + (Number(r.n) || 0), 0);
    const done = Number(rows.find((r) => r.column_key === "done")?.n) || 0;
    const me = p.members.find((m) => m.employeId === String(employeId));
    return { ...p, myRole: me?.role || "membre", tasksTotal: total, tasksDone: done };
  });
}

/** Détail d'un projet, uniquement si l'employé en est membre. */
export async function getProjectForEmploye(id, companyId, employeId) {
  const project = await getProjectById(id, companyId);
  if (!project || !isMember(project, employeId)) throw httpError(404, "Projet introuvable");
  const me = project.members.find((m) => m.employeId === String(employeId));
  return { ...project, myRole: me?.role || "membre" };
}

/**
 * Un membre fait avancer une tâche : colonne et cases de la checklist uniquement.
 * Le reste (titre, priorité, échéance…) reste réservé aux gestionnaires.
 */
export async function updateTaskProgressForEmploye(projectId, taskId, companyId, employeId, payload = {}) {
  const project = await getProjectForEmploye(projectId, companyId, employeId);
  assertNotLocked(project);
  if (project.status === "Terminé") throw httpError(403, "Ce projet est terminé.");
  const task = project.tasks.find((t) => Number(t.id) === Number(taskId));
  if (!task) throw httpError(404, "Tâche introuvable");

  const patch = {};
  if (payload.columnKey !== undefined) {
    if (!COLUMNS.has(payload.columnKey)) throw httpError(400, "Colonne invalide");
    patch.columnKey = payload.columnKey;
  }
  if (payload.checklistIndex !== undefined) {
    const index = Number(payload.checklistIndex);
    if (!Number.isInteger(index) || index < 0 || index >= task.checklist.length) {
      throw httpError(400, "Élément de check-list introuvable");
    }
    patch.checklist = task.checklist.map((item, i) => {
      if (i !== index) return item;
      if (typeof item === "string") return { label: item, done: payload.done !== false };
      return { ...item, done: Boolean(payload.done) };
    });
  }
  if (!Object.keys(patch).length) return task;
  return updateTask(task.id, companyId, patch);
}

function normalizeMembers(raw, existing = []) {
  if (raw === undefined) return Array.isArray(existing) ? existing : [];
  if (!Array.isArray(raw)) return Array.isArray(existing) ? existing : [];
  return raw
    .map((m, i) => ({
      id: String(m?.id || m?.employeId || `m-${i + 1}`),
      employeId: m?.employeId != null ? String(m.employeId) : "",
      name: String(m?.name || "").trim(),
      photo: String(m?.photo || "").trim(),
      role: m?.role === "chef" ? "chef" : "membre",
    }))
    .filter((m) => m.name);
}

function normalizeProject(payload = {}, existing = {}) {
  const name = String(payload.name ?? existing.name ?? "").trim();
  const statusRaw = String(payload.status ?? existing.status ?? "Actif").trim();
  const startDate = String(
    payload.startDate ?? payload.start_date ?? existing.startDate ?? "",
  ).trim();
  const deadline = String(
    payload.deadline ?? payload.endDate ?? existing.deadline ?? "",
  ).trim();
  const desc = String(
    payload.desc ?? payload.description ?? existing.desc ?? "",
  ).trim();
  const cover = Number(
    payload.cover ?? payload.cover_index ?? existing.cover ?? 0,
  );
  const coverUrl = String(
    payload.coverUrl ?? payload.cover_url ?? existing.coverUrl ?? "",
  ).trim();
  const comments = Number(payload.comments ?? existing.comments ?? 0);
  const members = normalizeMembers(payload.members, existing.members);
  const visibleMembers =
    payload.visibleMembers != null
      ? Number(payload.visibleMembers)
      : Math.min(members.length, 4);
  const extraMembers =
    payload.extraMembers != null
      ? Number(payload.extraMembers)
      : Math.max(0, members.length - visibleMembers);
  const locked =
    payload.locked !== undefined
      ? Boolean(payload.locked)
      : Boolean(existing.locked);
  const columnTitles =
    payload.columnTitles !== undefined
      ? payload.columnTitles && typeof payload.columnTitles === "object"
        ? payload.columnTitles
        : {}
      : existing.columnTitles || {};
  const archivedColumns =
    payload.archivedColumns !== undefined
      ? Array.isArray(payload.archivedColumns)
        ? payload.archivedColumns
        : []
      : existing.archivedColumns || [];
  const nextSessionAt = String(
    payload.nextSessionAt ?? existing.nextSessionAt ?? "",
  ).trim();

  return {
    name,
    status: STATUSES.has(statusRaw) ? statusRaw : "Actif",
    startDate,
    deadline,
    desc,
    cover: Number.isFinite(cover) ? cover : 0,
    coverUrl,
    comments: Number.isFinite(comments) ? comments : 0,
    visibleMembers: Number.isFinite(visibleMembers) ? visibleMembers : 0,
    extraMembers: Number.isFinite(extraMembers) ? extraMembers : 0,
    members,
    locked,
    columnTitles,
    archivedColumns,
    nextSessionAt,
  };
}

function projectInsertParams(companyId, fields, id = null) {
  const base = [
    companyId,
    fields.name,
    fields.status,
    fields.startDate || null,
    fields.deadline || null,
    fields.desc || null,
    fields.cover,
    fields.coverUrl || null,
    fields.comments,
    fields.visibleMembers,
    fields.extraMembers,
    fields.members.length ? JSON.stringify(fields.members) : null,
    fields.locked ? 1 : 0,
    Object.keys(fields.columnTitles || {}).length
      ? JSON.stringify(fields.columnTitles)
      : null,
    fields.archivedColumns?.length
      ? JSON.stringify(fields.archivedColumns)
      : null,
    fields.nextSessionAt || null,
  ];
  return id != null ? [id, ...base] : base;
}

export async function createProject(companyId, payload = {}) {
  const fields = normalizeProject(payload);
  if (!fields.name) throw httpError(400, "Le nom du projet est requis");
  assertValidProjectDates(fields);

  const { id } = await run(
    `INSERT INTO projects (
      company_id, name, status, start_date, deadline, description, cover_index,
      cover_url, comments_count, visible_members, extra_members,
      members_json, locked, column_titles_json, archived_columns_json, next_session_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    projectInsertParams(companyId, fields),
  );

  const created = await getProjectById(id, companyId);
  await notifyNewMembers(companyId, created, [], created.members);
  return created;
}

async function notifyNewMembers(companyId, project, previous, next) {
  try {
    await notifyAddedToProject(companyId, project, addedMemberEmployeIds(previous, next));
  } catch (err) {
    console.error("Notification ajout projet :", err.message);
  }
}

export async function updateProject(id, companyId, payload = {}) {
  const projectId = Number(id);
  const existing = await getProjectById(projectId, companyId);
  if (!existing) throw httpError(404, "Projet introuvable");

  // Verrou : seul le toggle locked (et lecture) est autorisé
  const onlyUnlockOrLock =
    payload &&
    Object.keys(payload).every((k) =>
      ["locked", "id"].includes(k),
    );
  if (existing.locked && !onlyUnlockOrLock && payload.locked !== false) {
    assertNotLocked(existing);
  }

  const fields = normalizeProject(payload, existing);
  if (!fields.name) throw httpError(400, "Le nom du projet est requis");
  if (DATE_KEYS.some((k) => payload[k] !== undefined)) assertValidProjectDates(fields);

  await run(
    `UPDATE projects SET
      name = ?, status = ?, start_date = ?, deadline = ?, description = ?,
      cover_index = ?, cover_url = ?,
      comments_count = ?, visible_members = ?, extra_members = ?,
      members_json = ?, locked = ?, column_titles_json = ?,
      archived_columns_json = ?, next_session_at = ?,
      updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [
      fields.name,
      fields.status,
      fields.startDate || null,
      fields.deadline || null,
      fields.desc || null,
      fields.cover,
      fields.coverUrl || null,
      fields.comments,
      fields.visibleMembers,
      fields.extraMembers,
      fields.members.length ? JSON.stringify(fields.members) : null,
      fields.locked ? 1 : 0,
      Object.keys(fields.columnTitles || {}).length
        ? JSON.stringify(fields.columnTitles)
        : null,
      fields.archivedColumns?.length
        ? JSON.stringify(fields.archivedColumns)
        : null,
      fields.nextSessionAt || null,
      projectId,
      companyId,
    ],
  );

  const updated = await getProjectById(projectId, companyId);
  await notifyNewMembers(companyId, updated, existing.members, updated.members);
  return updated;
}

export async function deleteProject(id, companyId) {
  const projectId = Number(id);
  const existing = await getProjectById(projectId, companyId);
  if (!existing) throw httpError(404, "Projet introuvable");
  assertNotLocked(existing);

  await run(
    `UPDATE projects
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [projectId, companyId],
  );
  await run(
    `UPDATE project_tasks
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE project_id = ?`,
    [projectId],
  );
  return { id: projectId, deleted: true };
}

function normalizeTask(payload = {}, existing = {}) {
  const title = String(payload.title ?? existing.title ?? "").trim();
  const description = String(
    payload.description ?? existing.description ?? "",
  ).trim();
  const columnRaw = String(
    payload.columnKey ?? payload.column_key ?? existing.columnKey ?? "todo",
  ).trim();
  const priorityRaw = String(
    payload.priority ?? existing.priority ?? "Moyen",
  ).trim();
  const deadlineLine = String(
    payload.deadlineLine ?? existing.deadlineLine ?? "",
  ).trim();
  const sortOrder = Number(payload.sortOrder ?? existing.sortOrder ?? 0);
  const tags =
    payload.tags !== undefined
      ? Array.isArray(payload.tags)
        ? payload.tags.map(String).map((t) => t.trim()).filter(Boolean)
        : []
      : existing.tags || [];
  const checklist =
    payload.checklist !== undefined
      ? Array.isArray(payload.checklist)
        ? payload.checklist
        : []
      : existing.checklist || [];
  const attachment =
    payload.attachment !== undefined
      ? payload.attachment
      : existing.attachment ?? null;

  return {
    title,
    description,
    columnKey: COLUMNS.has(columnRaw) ? columnRaw : "todo",
    priority: PRIORITIES.has(priorityRaw) ? priorityRaw : "Moyen",
    deadlineLine,
    sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
    commentsCount: Number(payload.commentsCount ?? existing.commentsCount ?? 0) || 0,
    filesCount:
      Number(
        payload.filesCount ??
          existing.filesCount ??
          (attachment ? 1 : 0),
      ) || 0,
    visibleAvatars: Number(payload.visibleAvatars ?? existing.visibleAvatars ?? 0) || 0,
    extraAvatars: Number(payload.extraAvatars ?? existing.extraAvatars ?? 0) || 0,
    tags,
    checklist,
    attachment:
      attachment && typeof attachment === "object" ? attachment : null,
  };
}

async function getProjectForTaskMutation(projectId, companyId) {
  const project = await getProjectById(projectId, companyId);
  if (!project) throw httpError(404, "Projet introuvable");
  assertNotLocked(project);
  return project;
}

export async function createTask(projectId, companyId, payload = {}) {
  await getProjectForTaskMutation(projectId, companyId);
  const fields = normalizeTask(payload);
  if (!fields.title) throw httpError(400, "Le titre de la tâche est requis");

  const { id } = await run(
    `INSERT INTO project_tasks (
      project_id, column_key, sort_order, priority, title, description,
      deadline_line, comments_count, files_count, visible_avatars, extra_avatars,
      tags_json, checklist_json, attachment_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      Number(projectId),
      fields.columnKey,
      fields.sortOrder,
      fields.priority,
      fields.title,
      fields.description || null,
      fields.deadlineLine || null,
      fields.commentsCount,
      fields.filesCount,
      fields.visibleAvatars,
      fields.extraAvatars,
      fields.tags.length ? JSON.stringify(fields.tags) : null,
      fields.checklist.length ? JSON.stringify(fields.checklist) : null,
      fields.attachment ? JSON.stringify(fields.attachment) : null,
    ],
  );

  const row = await one(`SELECT * FROM project_tasks WHERE id = ?`, [id]);
  return mapTaskRow(row);
}

export async function updateTask(taskId, companyId, payload = {}) {
  const row = await one(
    `SELECT t.* FROM project_tasks t
     INNER JOIN projects p ON p.id = t.project_id
     WHERE t.id = ? AND p.company_id = ? AND t.deleted_at IS NULL AND p.deleted_at IS NULL`,
    [Number(taskId), companyId],
  );
  if (!row) throw httpError(404, "Tâche introuvable");
  await getProjectForTaskMutation(row.project_id, companyId);

  const existing = mapTaskRow(row);
  const fields = normalizeTask(payload, existing);
  if (!fields.title) throw httpError(400, "Le titre de la tâche est requis");

  await run(
    `UPDATE project_tasks SET
      column_key = ?, sort_order = ?, priority = ?, title = ?, description = ?,
      deadline_line = ?, comments_count = ?, files_count = ?,
      visible_avatars = ?, extra_avatars = ?,
      tags_json = ?, checklist_json = ?, attachment_json = ?,
      updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [
      fields.columnKey,
      fields.sortOrder,
      fields.priority,
      fields.title,
      fields.description || null,
      fields.deadlineLine || null,
      fields.commentsCount,
      fields.filesCount,
      fields.visibleAvatars,
      fields.extraAvatars,
      fields.tags.length ? JSON.stringify(fields.tags) : null,
      fields.checklist.length ? JSON.stringify(fields.checklist) : null,
      fields.attachment ? JSON.stringify(fields.attachment) : null,
      Number(taskId),
    ],
  );

  const updated = await one(`SELECT * FROM project_tasks WHERE id = ?`, [
    Number(taskId),
  ]);
  return mapTaskRow(updated);
}

export async function deleteTask(taskId, companyId) {
  const row = await one(
    `SELECT t.id, t.project_id FROM project_tasks t
     INNER JOIN projects p ON p.id = t.project_id
     WHERE t.id = ? AND p.company_id = ? AND t.deleted_at IS NULL AND p.deleted_at IS NULL`,
    [Number(taskId), companyId],
  );
  if (!row) throw httpError(404, "Tâche introuvable");
  await getProjectForTaskMutation(row.project_id, companyId);

  await run(
    `UPDATE project_tasks
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [Number(taskId)],
  );
  return { id: Number(taskId), deleted: true };
}

export async function replaceCompanyProjects(companyId, projects) {
  const list = Array.isArray(projects) ? projects : [];

  await tx(async (db) => {
    await db.run(
      `DELETE FROM project_tasks WHERE project_id IN (
         SELECT id FROM projects WHERE company_id = ?
       )`,
      [companyId],
    );
    await db.run(`DELETE FROM projects WHERE company_id = ?`, [companyId]);

    for (const item of list) {
      const fields = normalizeProject(item);
      if (!fields.name) continue;
      const hasId = item.id != null && Number.isFinite(Number(item.id));
      let projectId;
      if (hasId) {
        await db.run(
          `INSERT INTO projects (
            id, company_id, name, status, start_date, deadline, description, cover_index,
            cover_url, comments_count, visible_members, extra_members,
            members_json, locked, column_titles_json, archived_columns_json, next_session_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          projectInsertParams(companyId, fields, Number(item.id)),
        );
        projectId = Number(item.id);
      } else {
        const result = await db.run(
          `INSERT INTO projects (
            company_id, name, status, start_date, deadline, description, cover_index,
            cover_url, comments_count, visible_members, extra_members,
            members_json, locked, column_titles_json, archived_columns_json, next_session_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          projectInsertParams(companyId, fields),
        );
        projectId = result.id;
      }

      const tasks = Array.isArray(item.tasks) ? item.tasks : [];
      for (const t of tasks) {
        const tf = normalizeTask(t);
        if (!tf.title) continue;
        const taskParams = [
          projectId,
          tf.columnKey,
          tf.sortOrder,
          tf.priority,
          tf.title,
          tf.description || null,
          tf.deadlineLine || null,
          tf.commentsCount,
          tf.filesCount,
          tf.visibleAvatars,
          tf.extraAvatars,
          tf.tags.length ? JSON.stringify(tf.tags) : null,
          tf.checklist.length ? JSON.stringify(tf.checklist) : null,
          tf.attachment ? JSON.stringify(tf.attachment) : null,
        ];
        if (t.id != null && Number.isFinite(Number(t.id))) {
          await db.run(
            `INSERT INTO project_tasks (
              id, project_id, column_key, sort_order, priority, title, description,
              deadline_line, comments_count, files_count, visible_avatars, extra_avatars,
              tags_json, checklist_json, attachment_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [Number(t.id), ...taskParams],
          );
        } else {
          await db.run(
            `INSERT INTO project_tasks (
              project_id, column_key, sort_order, priority, title, description,
              deadline_line, comments_count, files_count, visible_avatars, extra_avatars,
              tags_json, checklist_json, attachment_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            taskParams,
          );
        }
      }
    }
  });

  return listProjects(companyId);
}
