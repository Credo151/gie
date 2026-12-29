import { many, one, run } from "../db/client.js";
import { getEmployeById } from "./employesService.js";
import { logActivity } from "./activityService.js";

const KINDS = new Set(["function", "task", "mission"]);
const STATUSES = new Set(["todo", "doing", "done"]);

const KIND_LABELS = {
  function: "Fonction",
  task: "Tâche",
  mission: "Mission",
};

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function mapAssignment(row) {
  if (!row) return null;
  return {
    id: row.id,
    companyId: row.companyId,
    employeeId: row.employeeId,
    kind: row.kind,
    kindLabel: KIND_LABELS[row.kind] || row.kind,
    title: row.title,
    description: row.description || "",
    status: row.status,
    dueDate: row.dueDate || "",
    assignedBy: row.assignedBy,
    assignedByName: row.assignedByName || "",
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const SELECT = `
  SELECT id, company_id AS "companyId", employee_id AS "employeeId",
         kind, title, description, status, due_date AS "dueDate",
         assigned_by AS "assignedBy", assigned_by_name AS "assignedByName",
         created_at AS "createdAt", updated_at AS "updatedAt"
  FROM employee_assignments
`;

async function requireEmployee(companyId, employeeId) {
  const employe = await getEmployeById(employeeId, companyId);
  if (!employe) throw httpError(404, "Employé introuvable");
  return employe;
}

function cleanPayload(payload, { partial = false } = {}) {
  const next = {};
  if (!partial || payload.kind != null) {
    const kind = String(payload.kind || "");
    if (!KINDS.has(kind)) throw httpError(400, "Choisissez une fonction, une tâche ou une mission");
    next.kind = kind;
  }
  if (!partial || payload.title != null) {
    const title = String(payload.title || "").trim().slice(0, 160);
    if (!title) throw httpError(400, "Le titre est requis");
    next.title = title;
  }
  if (!partial || payload.description != null) {
    next.description = String(payload.description || "").trim().slice(0, 2000);
  }
  if (!partial || payload.status != null) {
    const status = String(payload.status || "todo");
    if (!STATUSES.has(status)) throw httpError(400, "Statut inconnu");
    next.status = status;
  }
  if (!partial || payload.dueDate != null) {
    const dueDate = String(payload.dueDate || "").trim();
    if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      throw httpError(400, "La date d'échéance est invalide");
    }
    next.dueDate = dueDate || null;
  }
  return next;
}

export async function listEmployeeAssignments(companyId, employeeId) {
  await requireEmployee(companyId, employeeId);
  const rows = await many(
    `${SELECT}
     WHERE company_id = ? AND employee_id = ?
     ORDER BY CASE status WHEN 'todo' THEN 0 WHEN 'doing' THEN 1 ELSE 2 END,
              due_date IS NULL, due_date, id DESC`,
    [Number(companyId), Number(employeeId)],
  );
  return rows.map(mapAssignment);
}

export async function createEmployeeAssignment(companyId, employeeId, payload, audit = {}) {
  const employe = await requireEmployee(companyId, employeeId);
  const data = cleanPayload(payload);
  const { id } = await run(
    `INSERT INTO employee_assignments
      (company_id, employee_id, kind, title, description, status, due_date, assigned_by, assigned_by_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      Number(companyId),
      Number(employeeId),
      data.kind,
      data.title,
      data.description || null,
      data.status,
      data.dueDate,
      audit.actorId || null,
      audit.actorName || null,
    ],
  );
  await logActivity({
    type: "employee_assignment_created",
    label: `${KIND_LABELS[data.kind]} assignée`,
    detail: `${employe.fullName || employe.nom || "Employé"} — ${data.title}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });
  const { notifyAssignmentCreated } = await import("./employeeNotificationsService.js");
  await notifyAssignmentCreated(companyId, employeeId, {
    kindLabel: KIND_LABELS[data.kind],
    title: data.title,
  });
  return mapAssignment(await one(`${SELECT} WHERE id = ?`, [id]));
}

export async function updateEmployeeAssignment(
  companyId,
  employeeId,
  assignmentId,
  payload,
  { employeeOnlyStatus = false } = {},
) {
  await requireEmployee(companyId, employeeId);
  const existing = await one(
    `${SELECT} WHERE id = ? AND company_id = ? AND employee_id = ?`,
    [Number(assignmentId), Number(companyId), Number(employeeId)],
  );
  if (!existing) throw httpError(404, "Affectation introuvable");

  const data = employeeOnlyStatus
    ? cleanPayload({ status: payload.status }, { partial: true })
    : cleanPayload(payload, { partial: true });

  await run(
    `UPDATE employee_assignments
     SET kind = ?, title = ?, description = ?, status = ?, due_date = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [
      data.kind || existing.kind,
      data.title || existing.title,
      data.description != null ? data.description || null : existing.description,
      data.status || existing.status,
      data.dueDate !== undefined ? data.dueDate : existing.dueDate || null,
      Number(assignmentId),
    ],
  );
  return mapAssignment(await one(`${SELECT} WHERE id = ?`, [Number(assignmentId)]));
}

export async function deleteEmployeeAssignment(companyId, employeeId, assignmentId, audit = {}) {
  const employe = await requireEmployee(companyId, employeeId);
  const existing = await one(
    `${SELECT} WHERE id = ? AND company_id = ? AND employee_id = ?`,
    [Number(assignmentId), Number(companyId), Number(employeeId)],
  );
  if (!existing) throw httpError(404, "Affectation introuvable");
  await run("DELETE FROM employee_assignments WHERE id = ?", [Number(assignmentId)]);
  await logActivity({
    type: "employee_assignment_deleted",
    label: "Affectation retirée",
    detail: `${employe.fullName || "Employé"} — ${existing.title}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });
}
