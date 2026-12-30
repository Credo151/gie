import bcrypt from "bcryptjs";
import { many, one, run } from "../db/client.js";
import {
  ACCESS_NONE,
  ACCESS_READ,
  ACCESS_WRITE,
  COMPANY_ACTION_KEYS,
  COMPANY_ADMIN_ROLES,
  COMPANY_PERMISSION_KEYS,
  COMPANY_USER,
} from "../constants/roles.js";
import { HOLDING, MOTHER, SUBSIDIARY } from "../constants/companyTypes.js";
import {
  APPOINTMENT_ASSISTANT,
  APPOINTMENT_COUNTRY,
  APPOINTMENT_EXECUTIVE,
  APPOINTMENT_FUNCTIONAL,
  APPOINTMENT_KINDS,
  APPOINTMENT_LABELS,
  APPOINTMENT_REGIONAL,
  APPOINTMENT_RESPONSABLE,
  APPOINTMENT_SECONDARY_ADMIN,
  FUNCTION_DOMAINS,
  appointmentLabel,
  appointmentOpensGroupView,
  defaultActionsForAppointment,
  defaultPermissionsForAppointment,
} from "../constants/groupAppointments.js";
import { generateTemporaryPassword } from "../utils/password.js";
import { getCompanyRecord } from "./companiesService.js";
import { logActivity } from "./activityService.js";
import { motDePasseSansMessagerie, sendStaffCredentialsEmail } from "./mailService.js";
import { normalizeActions, normalizePermissions } from "./companyTeamService.js";

const LEVELS = [ACCESS_NONE, ACCESS_READ, ACCESS_WRITE];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function parseList(json) {
  try {
    const value = JSON.parse(json || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function countryKey(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function mapAppointment(row) {
  if (!row) return null;
  const countries = parseList(row.countries_json).map(String);
  const companyIds = parseList(row.company_ids_json).map(Number).filter(Boolean);
  return {
    id: row.id,
    userId: row.user_id,
    holdingId: row.holding_id,
    kind: row.kind,
    label: appointmentLabel(row.kind, row.domain),
    domain: row.domain || null,
    countries,
    companyIds,
    permissions: normalizePermissions(JSON.parse(row.permissions_json || "{}")),
    actions: normalizeActions(JSON.parse(row.actions_json || "{}"), {
      rh: ACCESS_WRITE,
    }),
    groupView: appointmentOpensGroupView(row.kind, countries, companyIds),
  };
}

export async function getAppointmentByUserId(userId) {
  const row = await one("SELECT * FROM group_appointments WHERE user_id = ?", [Number(userId)]);
  return mapAppointment(row);
}

/** Siège du groupe auquel appartient une entreprise. */
export async function holdingIdForCompany(companyId) {
  let current = await getCompanyRecord(companyId);
  const seen = new Set();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    if (current.company_type === HOLDING) return current.id;
    if (!current.parent_id) return null;
    current = await getCompanyRecord(current.parent_id);
  }
  return null;
}

export async function listGroupEntities(holdingId) {
  const holding = await getCompanyRecord(holdingId);
  if (!holding || holding.company_type !== HOLDING) return [];
  const rows = await many(
    `SELECT c.id, c.name, c.company_type AS "companyType", c.parent_id AS "parentId",
            COALESCE(NULLIF(s.country, ''), c.country, '') AS country
     FROM companies c
     LEFT JOIN company_settings s ON s.company_id = c.id
     WHERE c.deleted_at IS NULL
       AND (c.id = ? OR c.parent_id = ? OR c.parent_id IN (
         SELECT id FROM companies WHERE parent_id = ? AND company_type = ? AND deleted_at IS NULL
       ))
     ORDER BY c.name`,
    [holdingId, holdingId, holdingId, MOTHER],
  );
  return rows.map((row) => ({
    id: Number(row.id),
    name: row.name || "",
    companyType: row.companyType,
    parentId: row.parentId == null ? null : Number(row.parentId),
    country: row.country || "",
  }));
}

export async function listGroupCountries(holdingId) {
  const entities = await listGroupEntities(holdingId);
  const seen = new Map();
  for (const entity of entities) {
    const key = countryKey(entity.country);
    if (key && !seen.has(key)) seen.set(key, entity.country);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, "fr"));
}

function entityInScope(entity, appointment, homeCompanyId) {
  if (Number(entity.id) === Number(homeCompanyId)) return true;
  if (!appointment) return false;
  if (
    appointment.kind === APPOINTMENT_SECONDARY_ADMIN ||
    appointment.kind === APPOINTMENT_ASSISTANT ||
    (appointment.kind === APPOINTMENT_EXECUTIVE &&
      appointment.countries.length === 0 &&
      appointment.companyIds.length === 0)
  ) {
    return true;
  }
  if (appointment.companyIds.includes(Number(entity.id))) return true;
  const allowed = new Set(appointment.countries.map(countryKey));
  return allowed.has(countryKey(entity.country));
}

/** Entreprises ouvertes par le poste local et par la nomination. */
export async function listAccessibleCompanyIds(user) {
  const homeId = Number(user?.companyId);
  if (!homeId) return [];
  const appointment = await getAppointmentByUserId(user.sub || user.id);
  const holdingId = appointment?.holdingId || (await holdingIdForCompany(homeId));
  if (!holdingId) return [homeId];

  const isHomeAdmin =
    COMPANY_ADMIN_ROLES.includes(user.role) &&
    (await getCompanyRecord(homeId))?.company_type !== SUBSIDIARY;

  if (isHomeAdmin && !appointment) {
    const entities = await listGroupEntities(holdingId);
    if ((await getCompanyRecord(homeId))?.company_type === HOLDING) {
      return entities.map((entity) => entity.id);
    }
    return entities
      .filter((entity) => entity.id === homeId || entity.parentId === homeId)
      .map((entity) => entity.id);
  }

  if (!appointment) return [homeId];
  const entities = await listGroupEntities(holdingId);
  return entities
    .filter((entity) => entityInScope(entity, appointment, homeId))
    .map((entity) => entity.id);
}

export async function canAccessAppointedCompany(user, targetCompanyId) {
  const ids = await listAccessibleCompanyIds(user);
  return ids.includes(Number(targetCompanyId));
}

export async function isSecondaryAdmin(user) {
  const appointment = await getAppointmentByUserId(user?.sub || user?.id);
  return appointment?.kind === APPOINTMENT_SECONDARY_ADMIN;
}

/** PDG = administrateur principal du siège, pas l'admin secondaire. */
export async function isPdg(user) {
  if (!user?.companyId || !COMPANY_ADMIN_ROLES.includes(user.role)) return false;
  const company = await getCompanyRecord(user.companyId);
  return company?.company_type === HOLDING;
}

export async function assertPdg(user, message) {
  if (await isPdg(user)) return;
  throw httpError(403, message || "Action réservée au PDG du groupe");
}

export async function canManageGroup(user) {
  if (await isPdg(user)) return true;
  if (await isSecondaryAdmin(user)) return true;
  const company = user?.companyId ? await getCompanyRecord(user.companyId) : null;
  return Boolean(
    company &&
      COMPANY_ADMIN_ROLES.includes(user.role) &&
      (company.company_type === HOLDING || company.company_type === MOTHER),
  );
}

function cleanCountries(kind, countries, available) {
  const availableKeys = new Map(available.map((country) => [countryKey(country), country]));
  const cleaned = [];
  for (const country of Array.isArray(countries) ? countries : []) {
    const match = availableKeys.get(countryKey(country));
    if (match && !cleaned.includes(match)) cleaned.push(match);
  }
  if (kind === APPOINTMENT_COUNTRY && cleaned.length !== 1) {
    throw httpError(400, "Un directeur de pays reçoit exactement un pays");
  }
  if (kind === APPOINTMENT_REGIONAL && cleaned.length < 1) {
    throw httpError(400, "Un directeur régional reçoit au moins un pays");
  }
  if (kind === APPOINTMENT_RESPONSABLE && cleaned.length !== 1) {
    throw httpError(400, "Un responsable est créé dans un seul pays");
  }
  return cleaned;
}

function cleanPermissions(raw, fallback) {
  const source = raw && typeof raw === "object" ? raw : fallback;
  return Object.fromEntries(
    COMPANY_PERMISSION_KEYS.map((key) => [
      key,
      LEVELS.includes(source[key]) ? source[key] : fallback[key] || ACCESS_NONE,
    ]),
  );
}

async function uniqueUsername(email) {
  const base =
    email.split("@")[0].replace(/[^a-z0-9._-]/gi, "").toLowerCase().slice(0, 40) || "compte";
  let candidate = base;
  for (let suffix = 1; await one("SELECT 1 FROM users WHERE username = ?", [candidate]); suffix += 1) {
    candidate = `${base}${suffix}`;
  }
  return candidate;
}

export async function listAppointments(holdingId) {
  const rows = await many(
    `SELECT a.*, u.full_name AS "fullName", u.email, u.username, u.status,
            u.must_change_password AS "mustChangePassword", u.company_id AS "companyId"
     FROM group_appointments a
     JOIN users u ON u.id = a.user_id
     WHERE a.holding_id = ?
     ORDER BY lower(u.full_name)`,
    [Number(holdingId)],
  );
  return rows.map((row) => ({
    ...mapAppointment(row),
    fullName: row.fullName,
    email: row.email,
    username: row.username,
    status: row.status || "active",
    mustChangePassword: Boolean(row.mustChangePassword),
    companyId: row.companyId,
  }));
}

async function appointmentUserRow(userId) {
  const row = await one(
    `SELECT id, username, email, full_name, status, must_change_password, token_version, company_id, role
     FROM users WHERE id = ?`,
    [Number(userId)],
  );
  if (!row) throw httpError(404, "Utilisateur introuvable");
  return row;
}

async function assertCanManageAppointment(actor, appointment, { removing = false } = {}) {
  const actorHoldingId = await holdingIdForCompany(actor?.companyId);
  if (!actorHoldingId || Number(actorHoldingId) !== Number(appointment.holdingId)) {
    throw httpError(404, "Nomination introuvable");
  }
  if (appointment.kind === APPOINTMENT_SECONDARY_ADMIN) {
    await assertPdg(
      actor,
      removing ? "Seul le PDG peut retirer l'admin secondaire" : "Seul le PDG peut modifier l'admin secondaire",
    );
    return;
  }
  if (appointment.kind === APPOINTMENT_RESPONSABLE) {
    const actorAppointment = await getAppointmentByUserId(actor.sub);
    const director =
      actorAppointment?.kind === APPOINTMENT_COUNTRY ||
      actorAppointment?.kind === APPOINTMENT_REGIONAL;
    if (!director) {
      throw httpError(403, removing ? "Retrait non autorisé" : "Modification non autorisée");
    }
    const allowed = new Set((actorAppointment.countries || []).map(countryKey));
    if (allowed.size && !(appointment.countries || []).some((country) => allowed.has(countryKey(country)))) {
      throw httpError(403, "Ce compte est hors de votre périmètre");
    }
    return;
  }
  if ((await isPdg(actor)) || (await isSecondaryAdmin(actor))) return;
  throw httpError(403, removing ? "Retrait non autorisé" : "Modification non autorisée");
}

/**
 * Qui peut ouvrir une session « connecté en tant que » sur un compte :
 * le siège sur les grands postes, un directeur sur les responsables de son périmètre,
 * l'admin d'une entreprise sur les gestionnaires de cette entreprise.
 */
export async function assertCanImpersonateUser(actor, targetUserId) {
  const targetId = Number(targetUserId);
  if (!Number.isInteger(targetId) || targetId <= 0) throw httpError(400, "Utilisateur invalide");
  if (Number(actor.sub) === targetId) throw httpError(400, "Vous êtes déjà connecté à ce compte");

  const target = await one(
    `SELECT id, role, company_id, status FROM users WHERE id = ?`,
    [targetId],
  );
  if (!target) throw httpError(404, "Utilisateur introuvable");
  if ((target.status || "active") === "disabled") {
    throw httpError(403, "Ce compte est suspendu");
  }

  const appointment = await getAppointmentByUserId(targetId);
  if (appointment) {
    await assertCanManageAppointment(actor, appointment);
    return target;
  }

  if (!COMPANY_ADMIN_ROLES.includes(actor.role)) {
    throw httpError(403, "Consultation non autorisée");
  }
  if (Number(target.company_id) !== Number(actor.companyId)) {
    throw httpError(403, "Ce compte n'appartient pas à votre entreprise");
  }
  if (target.role !== COMPANY_USER && target.role !== "rh_manager") {
    throw httpError(403, "Seuls les comptes gestionnaires peuvent être consultés");
  }
  return target;
}

async function deliverAppointmentCredentials(userRow, appointment, temporaryPassword) {
  const company = await getCompanyRecord(userRow.company_id);
  const mail = await sendStaffCredentialsEmail({
    to: userRow.email,
    fullName: userRow.full_name,
    username: userRow.username,
    temporaryPassword,
    companyName: company?.name,
    roleName: appointment.label,
    userId: userRow.id,
    tokenVersion: Number(userRow.token_version || 0),
  });
  return {
    email: userRow.email,
    username: userRow.username,
    temporaryPassword: motDePasseSansMessagerie(mail, temporaryPassword),
    emailSent: mail.sent,
    emailSimulated: Boolean(mail.simulated),
    emailError: mail.error || null,
  };
}

/**
 * Crée le compte et sa nomination.
 * Le PDG crée les directeurs, son assistant et, seul, l'admin secondaire.
 * Un directeur de pays ou régional crée les responsables de son périmètre.
 */
export async function createAppointment(actor, payload, audit = {}) {
  const kind = String(payload?.kind || "");
  if (!APPOINTMENT_KINDS.includes(kind)) throw httpError(400, "Type de nomination inconnu");

  const actorAppointment = await getAppointmentByUserId(actor.sub);
  const holdingId = await holdingIdForCompany(actor.companyId);
  if (!holdingId) throw httpError(403, "Les nominations concernent un groupe");

  if (kind === APPOINTMENT_SECONDARY_ADMIN) {
    await assertPdg(actor, "Seul le PDG peut nommer l'admin secondaire");
    const existing = await one(
      "SELECT id FROM group_appointments WHERE holding_id = ? AND kind = ?",
      [holdingId, APPOINTMENT_SECONDARY_ADMIN],
    );
    if (existing) throw httpError(409, "Un admin secondaire est déjà nommé");
  } else if (kind === APPOINTMENT_RESPONSABLE) {
    const director =
      actorAppointment?.kind === APPOINTMENT_COUNTRY ||
      actorAppointment?.kind === APPOINTMENT_REGIONAL;
    if (!director) {
      throw httpError(403, "Seuls les directeurs de pays ou régionaux créent un responsable");
    }
  } else if (!(await isPdg(actor)) && !(await isSecondaryAdmin(actor))) {
    throw httpError(403, "Seul le siège peut créer cette nomination");
  }

  const fullName = String(payload?.fullName || "").trim().slice(0, 120);
  const email = String(payload?.email || "").trim().toLowerCase();
  if (!fullName) throw httpError(400, "Le nom complet est requis");
  if (!EMAIL_PATTERN.test(email)) throw httpError(400, "L'adresse e-mail est invalide");
  if (await one("SELECT id FROM users WHERE lower(email) = ?", [email])) {
    throw httpError(409, "Un compte existe déjà avec cet e-mail");
  }

  const available = await listGroupCountries(holdingId);
  let countries = cleanCountries(
    kind === APPOINTMENT_EXECUTIVE || kind === APPOINTMENT_ASSISTANT
      ? APPOINTMENT_FUNCTIONAL
      : kind,
    payload?.countries,
    available,
  );
  if (kind === APPOINTMENT_FUNCTIONAL && countries.length < 1) {
    throw httpError(400, "Un directeur de fonction reçoit au moins un pays");
  }
  if (kind === APPOINTMENT_RESPONSABLE && actorAppointment) {
    const allowed = new Set(actorAppointment.countries.map(countryKey));
    if (allowed.size && !allowed.has(countryKey(countries[0]))) {
      throw httpError(403, "Ce pays est hors de votre périmètre");
    }
  }
  if (
    kind === APPOINTMENT_SECONDARY_ADMIN ||
    kind === APPOINTMENT_ASSISTANT ||
    (kind === APPOINTMENT_EXECUTIVE && (!payload?.countries || payload.countries.length === 0))
  ) {
    countries = [];
  }

  const domain = kind === APPOINTMENT_FUNCTIONAL ? String(payload?.domain || "other") : null;
  if (domain && !FUNCTION_DOMAINS[domain]) throw httpError(400, "Domaine inconnu");

  const permissions = cleanPermissions(
    payload?.permissions,
    defaultPermissionsForAppointment(kind, domain || "other"),
  );
  const actions = {
    ...defaultActionsForAppointment(kind),
    ...(payload?.actions && typeof payload.actions === "object" ? payload.actions : {}),
  };
  const cleanActions = Object.fromEntries(
    COMPANY_ACTION_KEYS.map((key) => [key, actions[key] === true]),
  );

  const homeCompanyId = await homeCompanyFor(holdingId, kind, countries);
  const temporaryPassword = generateTemporaryPassword();
  const username = await uniqueUsername(email);
  const { id } = await run(
    `INSERT INTO users (username, email, password_hash, role, company_id, full_name, must_change_password)
     VALUES (?, ?, ?, ?, ?, ?, 1)`,
    [username, email, bcrypt.hashSync(temporaryPassword, 10), COMPANY_USER, homeCompanyId, fullName],
  );
  await run(
    `INSERT INTO group_appointments
      (user_id, holding_id, kind, domain, countries_json, company_ids_json, permissions_json, actions_json, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      holdingId,
      kind,
      domain,
      JSON.stringify(countries),
      JSON.stringify([]),
      JSON.stringify(permissions),
      JSON.stringify(cleanActions),
      Number(actor.sub) || null,
    ],
  );

  const company = await getCompanyRecord(homeCompanyId);
  const mail = await sendStaffCredentialsEmail({
    to: email,
    fullName,
    username,
    temporaryPassword,
    companyName: company?.name,
    roleName: APPOINTMENT_LABELS[kind],
    userId: id,
    tokenVersion: 0,
  });
  await logActivity({
    type: "appointment_created",
    label: "Nomination créée",
    detail: `${fullName} — ${APPOINTMENT_LABELS[kind]}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  return {
    appointment: await getAppointmentByUserId(id),
    account: {
      email,
      username,
      temporaryPassword: motDePasseSansMessagerie(mail, temporaryPassword),
      emailSent: mail.sent,
      emailSimulated: Boolean(mail.simulated),
      emailError: mail.error || null,
    },
  };
}

async function homeCompanyFor(holdingId, kind, countries) {
  if (
    kind === APPOINTMENT_SECONDARY_ADMIN ||
    kind === APPOINTMENT_ASSISTANT ||
    kind === APPOINTMENT_EXECUTIVE
  ) {
    return holdingId;
  }
  const entities = await listGroupEntities(holdingId);
  const wanted = countryKey(countries[0]);
  const match = entities.find(
    (entity) => entity.id !== holdingId && countryKey(entity.country) === wanted,
  );
  return match?.id || holdingId;
}

export async function updateAppointment(actor, userId, payload, audit = {}) {
  const appointment = await getAppointmentByUserId(userId);
  if (!appointment) throw httpError(404, "Nomination introuvable");
  await assertCanManageAppointment(actor, appointment);
  const existing = await appointmentUserRow(userId);

  const fullName = String(payload?.fullName ?? existing.full_name).trim().slice(0, 120);
  if (!fullName) throw httpError(400, "Le nom complet est requis");
  const email = String(payload?.email ?? existing.email).trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) throw httpError(400, "L'adresse e-mail est invalide");
  const taken = await one("SELECT id FROM users WHERE lower(email) = ?", [email]);
  if (taken && Number(taken.id) !== Number(userId)) {
    throw httpError(409, "Un compte existe déjà avec cet e-mail");
  }

  const holdingId = appointment.holdingId;
  const available = await listGroupCountries(holdingId);
  const kind = appointment.kind;
  let countries = appointment.countries;
  if (payload?.countries != null) {
    countries = cleanCountries(
      kind === APPOINTMENT_EXECUTIVE || kind === APPOINTMENT_ASSISTANT
        ? APPOINTMENT_FUNCTIONAL
        : kind,
      payload.countries,
      available,
    );
    if (kind === APPOINTMENT_FUNCTIONAL && countries.length < 1) {
      throw httpError(400, "Un directeur de fonction reçoit au moins un pays");
    }
    if (
      kind === APPOINTMENT_SECONDARY_ADMIN ||
      kind === APPOINTMENT_ASSISTANT ||
      (kind === APPOINTMENT_EXECUTIVE && countries.length === 0)
    ) {
      countries = [];
    }
    const actorAppointment = await getAppointmentByUserId(actor.sub);
    if (kind === APPOINTMENT_RESPONSABLE && actorAppointment?.countries?.length) {
      const allowed = new Set(actorAppointment.countries.map(countryKey));
      if (!allowed.has(countryKey(countries[0]))) {
        throw httpError(403, "Ce pays est hors de votre périmètre");
      }
    }
  }

  const domain =
    kind === APPOINTMENT_FUNCTIONAL
      ? String(payload?.domain || appointment.domain || "other")
      : null;
  if (domain && !FUNCTION_DOMAINS[domain]) throw httpError(400, "Domaine inconnu");

  const permissions = cleanPermissions(
    payload?.permissions,
    appointment.permissions || defaultPermissionsForAppointment(kind, domain || "other"),
  );
  const actions = {
    ...defaultActionsForAppointment(kind),
    ...(appointment.actions || {}),
    ...(payload?.actions && typeof payload.actions === "object" ? payload.actions : {}),
  };
  const cleanActions = Object.fromEntries(
    COMPANY_ACTION_KEYS.map((key) => [key, actions[key] === true]),
  );

  const homeCompanyId = await homeCompanyFor(holdingId, kind, countries);
  await run(
    `UPDATE users SET full_name = ?, email = ?, company_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [fullName, email, homeCompanyId, Number(userId)],
  );
  await run(
    `UPDATE group_appointments
     SET domain = ?, countries_json = ?, permissions_json = ?, actions_json = ?
     WHERE user_id = ?`,
    [
      domain,
      JSON.stringify(countries),
      JSON.stringify(permissions),
      JSON.stringify(cleanActions),
      Number(userId),
    ],
  );
  await logActivity({
    type: "appointment_updated",
    label: "Compte de groupe modifié",
    detail: `${fullName} — ${appointment.label}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });
  return {
    ...(await getAppointmentByUserId(userId)),
    fullName,
    email,
    username: existing.username,
    status: existing.status || "active",
    mustChangePassword: Boolean(existing.must_change_password),
    companyId: homeCompanyId,
  };
}

export async function setAppointmentStatus(actor, userId, status, audit = {}) {
  const appointment = await getAppointmentByUserId(userId);
  if (!appointment) throw httpError(404, "Nomination introuvable");
  await assertCanManageAppointment(actor, appointment);
  if (!["active", "disabled"].includes(status)) throw httpError(400, "Statut invalide");
  await run(
    `UPDATE users SET status = ?,
       token_version = COALESCE(token_version, 0) + CASE WHEN ? = 'disabled' THEN 1 ELSE 0 END,
       updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [status, status, Number(userId)],
  );
  await logActivity({
    type: "account_status",
    label: status === "disabled" ? "Compte de groupe désactivé" : "Compte de groupe réactivé",
    detail: appointment.label,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });
  const userRow = await appointmentUserRow(userId);
  return {
    ...appointment,
    status: userRow.status || "active",
    fullName: userRow.full_name,
    email: userRow.email,
    username: userRow.username,
    mustChangePassword: Boolean(userRow.must_change_password),
  };
}

export async function resetAppointmentPassword(actor, userId, audit = {}) {
  const appointment = await getAppointmentByUserId(userId);
  if (!appointment) throw httpError(404, "Nomination introuvable");
  await assertCanManageAppointment(actor, appointment);
  const temporaryPassword = generateTemporaryPassword();
  await run(
    `UPDATE users SET password_hash = ?, must_change_password = 1,
       token_version = COALESCE(token_version, 0) + 1, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [bcrypt.hashSync(temporaryPassword, 10), Number(userId)],
  );
  await logActivity({
    type: "password_reset",
    label: "Mot de passe de groupe réinitialisé",
    detail: appointment.label,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });
  const userRow = await appointmentUserRow(userId);
  return {
    user: {
      id: userRow.id,
      fullName: userRow.full_name,
      email: userRow.email,
      username: userRow.username,
    },
    account: await deliverAppointmentCredentials(userRow, appointment, temporaryPassword),
  };
}

export async function deleteAppointment(actor, userId, audit = {}) {
  const appointment = await getAppointmentByUserId(userId);
  if (!appointment) throw httpError(404, "Nomination introuvable");
  await assertCanManageAppointment(actor, appointment, { removing: true });
  await run("DELETE FROM users WHERE id = ?", [Number(userId)]);
  await logActivity({
    type: "appointment_deleted",
    label: "Nomination retirée",
    detail: appointment.label,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });
}

export async function listCompanyActivity(user, limit = 50) {
  const ids = await listAccessibleCompanyIds(user);
  if (!ids.length) return [];
  const placeholders = ids.map(() => "?").join(", ");
  return many(
    `SELECT l.id, l.type, l.label, l.detail,
            l.actor_id AS "actorId", l.actor_name AS "actorName",
            l.ip_address AS "ipAddress", l.created_at AS "createdAt"
     FROM activity_logs l
     WHERE l.actor_id IN (SELECT id FROM users WHERE company_id IN (${placeholders}))
     ORDER BY l.created_at DESC, l.id DESC
     LIMIT ?`,
    [...ids, Math.min(Number(limit) || 100, 200)],
  );
}
