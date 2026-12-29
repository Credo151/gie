import { many, one, run } from "../db/client.js";
import { ACCESS_NONE, COMPANY_ACTION_KEYS, COMPANY_PERMISSION_KEYS, EMPLOYEE } from "../constants/roles.js";
import {
  normalizeActions,
  normalizePermissions,
} from "./companyTeamService.js";
import { isPdg, isSecondaryAdmin } from "./groupAppointmentService.js";
import { logActivity } from "./activityService.js";

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function parseJson(value) {
  try {
    return JSON.parse(value || "{}") || {};
  } catch {
    return {};
  }
}

export function emptyEmployeeAccess() {
  const permissions = normalizePermissions({});
  return { permissions, actions: normalizeActions({}, permissions) };
}

export function employeeAccessFromRow(row) {
  if (!row) return emptyEmployeeAccess();
  const permissions = normalizePermissions(parseJson(row.employee_permissions_json));
  const actions = normalizeActions(parseJson(row.employee_actions_json), permissions);
  return { permissions, actions };
}

export function hasEmployeeAdminAccess(access) {
  return COMPANY_PERMISSION_KEYS.some(
    (key) => access?.permissions?.[key] && access.permissions[key] !== ACCESS_NONE,
  );
}

export async function getEmployeeAdminAccess(userId) {
  const row = await one(
    `SELECT employee_permissions_json, employee_actions_json
     FROM users WHERE id = ? AND role = ?`,
    [Number(userId), EMPLOYEE],
  );
  return employeeAccessFromRow(row);
}

/** L'admin du groupe, ou l'admin d'une entreprise autonome, accorde ces droits. */
export async function assertCanGrantEmployeeAccess(actor) {
  if (await isSecondaryAdmin(actor)) return;
  if (await isPdg(actor)) return;
  const role = actor?.role;
  if (role === "company_admin" || role === "admin") {
    const company = await one("SELECT company_type FROM companies WHERE id = ?", [
      Number(actor.companyId),
    ]);
    if (!company?.company_type || company.company_type === "standalone") return;
  }
  throw httpError(403, "Seul l'admin du groupe peut modifier ces autorisations");
}

async function employeeAccount(companyId, employeId) {
  const employe = await one(
    `SELECT id, full_name AS "fullName" FROM employes
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [Number(employeId), Number(companyId)],
  );
  if (!employe) throw httpError(404, "Employé introuvable");
  const user = await one(
    `SELECT id, employee_permissions_json, employee_actions_json
     FROM users
     WHERE employee_id = ? AND company_id = ? AND role = ?`,
    [Number(employeId), Number(companyId), EMPLOYEE],
  );
  if (!user) throw httpError(404, "Cet employé n'a pas encore de compte");
  return { employe, user };
}

export async function readEmployeePermissions(companyId, employeId) {
  const { employe, user } = await employeeAccount(companyId, employeId);
  return {
    employeId: employe.id,
    fullName: employe.fullName,
    ...employeeAccessFromRow(user),
  };
}

export async function saveEmployeePermissions(companyId, employeId, payload, audit = {}) {
  const { employe, user } = await employeeAccount(companyId, employeId);
  const permissions = normalizePermissions(payload?.permissions);
  const actions = Object.fromEntries(
    COMPANY_ACTION_KEYS.map((key) => [key, payload?.actions?.[key] === true]),
  );
  const cleanActions = normalizeActions(actions, permissions);
  await run(
    `UPDATE users
     SET employee_permissions_json = ?, employee_actions_json = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [JSON.stringify(permissions), JSON.stringify(cleanActions), user.id],
  );
  await logActivity({
    type: "employee_permissions_updated",
    label: "Autorisations employé modifiées",
    detail: `${employe.fullName} (#${employe.id})`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });
  return {
    employeId: employe.id,
    fullName: employe.fullName,
    permissions,
    actions: cleanActions,
  };
}

export async function listEmployeeActivity(companyId, employeId, limit = 100) {
  const { employe, user } = await employeeAccount(companyId, employeId);
  const name = `%${String(employe.fullName || "").trim()}%`;
  const idTag = `%#${employe.id}%`;
  return many(
    `SELECT l.id, l.type, l.label, l.detail,
            l.actor_id AS "actorId", l.actor_name AS "actorName",
            l.ip_address AS "ipAddress", l.created_at AS "createdAt"
     FROM activity_logs l
     WHERE l.actor_id = ?
        OR (
          l.actor_id IN (SELECT id FROM users WHERE company_id = ?)
          AND (l.detail LIKE ? OR l.detail LIKE ?)
        )
     ORDER BY l.created_at DESC, l.id DESC
     LIMIT ?`,
    [user.id, Number(companyId), name, idTag, Math.min(Number(limit) || 100, 200)],
  );
}
