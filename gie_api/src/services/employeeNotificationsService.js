import { COMPANY_STAFF_ROLES } from "../constants/roles.js";
import { many, one, run } from "../db/client.js";

function toIsoUtc(value) {
  const text = String(value || "").trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text)) {
    return `${text.replace(" ", "T")}Z`;
  }
  return text;
}

function mapNotification(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    href: row.href || "",
    read: Boolean(row.read_at),
    createdAt: toIsoUtc(row.created_at),
  };
}

function congeRange(conge) {
  const start = conge.dateDebutLabel || conge.dateDebut || "";
  const end = conge.dateFinLabel || conge.dateFin || "";
  if (start && end && start !== end) return `du ${start} au ${end}`;
  if (start) return `du ${start}`;
  return "";
}

export async function notifyAssignmentCreated(companyId, employeId, { kindLabel, title }) {
  await notifyEmployeeUsers(companyId, employeId, {
    title: `${kindLabel} assignée`,
    body: title,
    href: "/mon-espace/missions",
  });
}

async function notifyEmployeeUsers(companyId, employeId, { title, body, href }) {
  const users = await many(
    `SELECT id FROM users
     WHERE company_id = ? AND employee_id = ? AND role = 'employee' AND status = 'active'`,
    [companyId, Number(employeId)],
  );
  if (!users.length) return;

  for (const user of users) {
    await run(
      `INSERT INTO notifications (company_id, user_id, title, body, href, created_at)
       VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [companyId, user.id, title, body, href],
    );
  }
}

/**
 * Préviens chaque compte employé lié à la fiche quand le congé est accepté.
 * N'envoie rien s'il n'y a pas de compte portail.
 */
export async function notifyCongeAccepted(companyId, conge) {
  const type = String(conge.typeConge || "").trim();
  const range = congeRange(conge);
  const title = "Demande de congé acceptée";
  const body = `Votre demande de congé${type ? ` « ${type} »` : ""}${
    range ? ` ${range}` : ""
  } a été acceptée.`;
  await notifyEmployeeUsers(companyId, conge.employeId, {
    title,
    body,
    href: `/mon-espace/conges/${conge.id}`,
  });
}

/**
 * Préviens chaque compte employé lié à la fiche quand le congé est refusé.
 */
export async function notifyCongeRefused(companyId, conge) {
  const type = String(conge.typeConge || "").trim();
  const range = congeRange(conge);
  const comment = String(conge.commentaireRh || "").trim();
  const title = "Demande de congé refusée";
  const base = `Votre demande de congé${type ? ` « ${type} »` : ""}${
    range ? ` ${range}` : ""
  } a été refusée.`;
  const body = comment ? `${base} Motif : ${comment}` : base;
  await notifyEmployeeUsers(companyId, conge.employeId, {
    title,
    body,
    href: `/mon-espace/conges/${conge.id}`,
  });
}

/**
 * Préviens les comptes liés aux fiches ajoutées comme membres d'un projet.
 * Compte employé → « Mes projets » ; compte administration → tableau du projet.
 */
export async function notifyAddedToProject(companyId, project, employeIds = []) {
  const ids = employeIds.map(Number).filter((id) => Number.isFinite(id) && id > 0);
  if (!project || !ids.length) return;
  const users = await many(
    `SELECT id, role, employee_id FROM users
     WHERE company_id = ? AND status = 'active' AND employee_id IN (${ids.map(() => "?").join(", ")})`,
    [companyId, ...ids],
  );
  for (const user of users) {
    const member = (project.members || []).find(
      (m) => String(m.employeId) === String(user.employee_id),
    );
    const role = member?.role === "chef" ? "chef de projet" : "membre";
    const href = COMPANY_STAFF_ROLES.includes(user.role)
      ? `/admin/gestion-projets/${project.id}`
      : `/mon-espace/projets/${project.id}`;
    await run(
      `INSERT INTO notifications (company_id, user_id, title, body, href, created_at)
       VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [
        companyId,
        user.id,
        "Ajout à un projet",
        `Vous avez été ajouté au projet « ${project.name} » en tant que ${role}.`,
        href,
      ],
    );
  }
}

function normalizeName(value) {
  return String(value || "")
    .trim()
    .toLocaleLowerCase("fr-FR")
    .replace(/\s+/g, " ");
}

/**
 * Comptes du supérieur hiérarchique : portail employé et/ou administration.
 * Le nom vient de la fiche, sinon du responsable du département.
 */
async function resolveSuperiorRecipients(companyId, conge) {
  const employeId = Number(conge.employeId);
  const employe = await one(
    `SELECT id, full_name, departement, form_data
     FROM employes
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [employeId, companyId],
  );
  if (!employe) return [];

  let form = {};
  try {
    form = JSON.parse(employe.form_data || "{}");
  } catch {
    form = {};
  }

  let superiorName = String(form?.professionnel?.superieur || "").trim();
  let superiorEmployeId = null;

  if (!superiorName && employe.departement) {
    const departments = await many(
      `SELECT responsable_id, responsable_name, nom
       FROM departements
       WHERE company_id = ?`,
      [companyId],
    );
    const deptKey = normalizeName(employe.departement);
    const dept = departments.find((row) => normalizeName(row.nom) === deptKey);
    if (dept) {
      superiorEmployeId = dept.responsable_id ? Number(dept.responsable_id) : null;
      superiorName = String(dept.responsable_name || "").trim();
    }
  }

  if (!superiorEmployeId && superiorName) {
    const people = await many(
      `SELECT id, full_name FROM employes
       WHERE company_id = ? AND deleted_at IS NULL`,
      [companyId],
    );
    const nameKey = normalizeName(superiorName);
    const match = people.find((row) => normalizeName(row.full_name) === nameKey);
    superiorEmployeId = match?.id ? Number(match.id) : null;
  }

  if (superiorEmployeId === employeId) superiorEmployeId = null;

  const users = await many(
    `SELECT id, role, employee_id, full_name
     FROM users
     WHERE company_id = ? AND status = 'active'`,
    [companyId],
  );
  const nameKey = normalizeName(superiorName);
  const selfKey = normalizeName(employe.full_name);
  const seen = new Set();
  const recipients = [];

  for (const user of users) {
    if (Number(user.employee_id) === employeId) continue;
    const linked =
      Boolean(superiorEmployeId) && Number(user.employee_id) === superiorEmployeId;
    const named =
      Boolean(nameKey) &&
      nameKey !== selfKey &&
      normalizeName(user.full_name) === nameKey;
    if (!linked && !named) continue;
    if (seen.has(user.id)) continue;
    seen.add(user.id);
    recipients.push(user);
  }

  return recipients;
}

/**
 * Préviens le supérieur quand une demande est envoyée (statut En attente).
 * Un même nom peut correspondre à un compte employé et à un compte administration.
 */
export async function notifySuperiorOfCongeRequest(companyId, conge) {
  if (!conge || conge.statut !== "En attente") return;

  const recipients = await resolveSuperiorRecipients(companyId, conge);
  if (!recipients.length) return;

  const employe = await one(
    `SELECT full_name FROM employes WHERE id = ? AND company_id = ?`,
    [Number(conge.employeId), companyId],
  );
  const who = String(employe?.full_name || conge.fullName || "Un employé").trim();
  const type = String(conge.typeConge || "").trim();
  const range = congeRange(conge);
  const title = "Nouvelle demande de congé";
  const body = `${who} a envoyé une demande de congé${type ? ` « ${type} »` : ""}${
    range ? ` ${range}` : ""
  }.`;

  for (const user of recipients) {
    const href = COMPANY_STAFF_ROLES.includes(user.role)
      ? `/admin/rh/conges/${conge.id}`
      : "";
    await run(
      `INSERT INTO notifications (company_id, user_id, title, body, href, created_at)
       VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [companyId, user.id, title, body, href],
    );
  }
}

export async function listNotificationsForUser(companyId, userId) {
  const rows = await many(
    `SELECT id, title, body, href, read_at, created_at
     FROM notifications
     WHERE user_id = ? AND company_id = ?
     ORDER BY created_at DESC, id DESC
     LIMIT 30`,
    [Number(userId), Number(companyId)],
  );
  return rows.map(mapNotification);
}

export async function markNotificationRead(companyId, userId, id) {
  const existing = await one(
    `SELECT id FROM notifications WHERE id = ? AND user_id = ? AND company_id = ?`,
    [Number(id), Number(userId), Number(companyId)],
  );
  if (!existing) {
    const err = new Error("Notification introuvable");
    err.status = 404;
    throw err;
  }
  await run(
    `UPDATE notifications SET read_at = ?
     WHERE id = ? AND user_id = ? AND company_id = ? AND read_at IS NULL`,
    [new Date().toISOString(), Number(id), Number(userId), Number(companyId)],
  );
  return listNotificationsForUser(companyId, userId);
}

export async function markAllNotificationsRead(companyId, userId) {
  await run(
    `UPDATE notifications SET read_at = ?
     WHERE user_id = ? AND company_id = ? AND read_at IS NULL`,
    [new Date().toISOString(), Number(userId), Number(companyId)],
  );
  return listNotificationsForUser(companyId, userId);
}
