import bcrypt from "bcryptjs";
import { many, one, run } from "../db/client.js";
import {
  ACCESS_NONE,
  ACCESS_READ,
  ACCESS_WRITE,
  COMPANY_ACTION_KEYS,
  COMPANY_ADMIN,
  COMPANY_PERMISSION_KEYS,
  COMPANY_USER,
  LEGACY_ADMIN,
  RH_MANAGER,
} from "../constants/roles.js";
import { generateTemporaryPassword } from "../utils/password.js";
import { getCompanyRecord, getEnabledModuleKeys } from "./companiesService.js";
import { logActivity } from "./activityService.js";
import { motDePasseSansMessagerie, sendStaffCredentialsEmail } from "./mailService.js";
import { HOLDING, MOTHER, STANDALONE, SUBSIDIARY } from "../constants/companyTypes.js";
import {
  deriveAccessFromGrants,
  normalizeCatalog,
  normalizeGrants,
  restrictGrants,
  restrictLegacyAccess,
} from "../constants/permissionGrants.js";

const ACCESS_LEVELS = [ACCESS_NONE, ACCESS_READ, ACCESS_WRITE];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TEAM_ROLES = [COMPANY_ADMIN, LEGACY_ADMIN, RH_MANAGER, COMPANY_USER];
const BUILTIN_ROLE_LABELS = {
  [COMPANY_ADMIN]: "Administrateur",
  [LEGACY_ADMIN]: "Administrateur",
  [RH_MANAGER]: "Gestionnaire RH",
};

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function audited(audit, type, label, detail) {
  return logActivity({
    type,
    label,
    detail,
    actorId: audit?.actorId,
    actorName: audit?.actorName,
    ipAddress: audit?.ipAddress,
  });
}

// ─── Rôles ────────────────────────────────────────────────────────────────

export function normalizePermissions(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  return Object.fromEntries(
    COMPANY_PERMISSION_KEYS.map((key) => [
      key,
      ACCESS_LEVELS.includes(source[key]) ? source[key] : ACCESS_NONE,
    ]),
  );
}

/**
 * Actions RH accordées. Sans accès RH, aucune. Un rôle enregistré avant les actions
 * garde ce que son niveau RH lui donnait (lecture : salaires, modification : tout).
 */
export function normalizeActions(raw, permissions) {
  const rh = permissions?.rh || ACCESS_NONE;
  const source =
    raw && typeof raw === "object"
      ? raw
      : {
          salaires_voir: rh !== ACCESS_NONE,
          paie_valider: rh === ACCESS_WRITE,
          employes_supprimer: rh === ACCESS_WRITE,
        };
  return Object.fromEntries(
    COMPANY_ACTION_KEYS.map((key) => [key, rh !== ACCESS_NONE && source[key] === true]),
  );
}

/** Permissions personnalisées cochées : `{ "<id>": true }`, limitées aux ids connus si fournis. */
function normalizeCustom(raw, allowedIds = null) {
  const source = raw && typeof raw === "object" ? raw : {};
  return Object.fromEntries(
    Object.entries(source)
      .filter(([key, value]) => value === true && (!allowedIds || allowedIds.has(String(key))))
      .map(([key]) => [String(key), true]),
  );
}

/** Droits d'un rôle, plafonnés par le dictionnaire en vigueur quand il est fourni. */
function parseRoleJson(json, catalog = null) {
  let raw = {};
  try {
    raw = JSON.parse(json || "{}") || {};
  } catch {
    raw = {};
  }
  const stored = normalizeGrants(raw.grants);
  const custom = normalizeCustom(raw.custom);
  if (Object.keys(stored).length) {
    const grants = restrictGrants(stored, catalog);
    const { permissions, actions } = deriveAccessFromGrants(grants);
    return { permissions, actions, custom, grants };
  }
  const legacy = normalizePermissions(raw);
  const { permissions, actions } = restrictLegacyAccess(
    { permissions: legacy, actions: normalizeActions(raw.actions, legacy) },
    catalog,
  );
  return { permissions, actions, custom, grants: {} };
}

function mapRole(row, catalog = null) {
  const { permissions, actions, custom, grants } = parseRoleJson(row.permissions_json, catalog);
  return {
    id: row.id,
    name: row.name,
    description: row.description || "",
    permissions,
    actions,
    custom,
    grants,
    usersCount: Number(row.users_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Modules proposés dans l'éditeur de rôles : ceux activés pour l'entreprise + paramètres. */
export async function getAssignableModules(companyId) {
  const enabled = new Set(await getEnabledModuleKeys(companyId));
  return COMPANY_PERMISSION_KEYS.filter((key) => key === "parametres" || enabled.has(key));
}

const ROLE_SELECT = `
  SELECT r.*,
    (SELECT COUNT(*) FROM users u WHERE u.company_role_id = r.id AND u.company_id = r.company_id) AS users_count
  FROM company_roles r`;

export async function listCompanyRoles(companyId) {
  const rows = await many(
    `${ROLE_SELECT} WHERE r.company_id = ? ORDER BY lower(r.name)`,
    [companyId],
  );
  if (!rows.length) return [];
  const catalog = await loadCatalog(companyId);
  return rows.map((row) => mapRole(row, catalog));
}

async function getRoleRow(companyId, roleId) {
  const row = await one(`${ROLE_SELECT} WHERE r.id = ? AND r.company_id = ?`, [
    Number(roleId),
    companyId,
  ]);
  if (!row) throw httpError(404, "Rôle introuvable");
  return row;
}

async function validateRolePayload(companyId, payload, exceptId = null) {
  const name = String(payload?.name || "").trim().slice(0, 60);
  if (!name) throw httpError(400, "Le nom du rôle est requis");
  const description = String(payload?.description || "").trim().slice(0, 240);

  const assignable = new Set(await getAssignableModules(companyId));
  const catalog = await loadCatalog(companyId);
  const incomingGrants = normalizeGrants(payload?.grants);
  const grants = Object.fromEntries(
    Object.entries(restrictGrants(incomingGrants, catalog)).filter(([key]) =>
      assignable.has(key.split(".")[0]),
    ),
  );
  const derived = Object.keys(incomingGrants).length ? deriveAccessFromGrants(grants) : null;
  const legacy = normalizePermissions(payload?.permissions);
  const { permissions, actions } =
    derived ||
    restrictLegacyAccess(
      { permissions: legacy, actions: normalizeActions(payload?.actions, legacy) },
      catalog,
    );
  for (const key of Object.keys(permissions)) {
    if (!assignable.has(key)) permissions[key] = ACCESS_NONE;
  }
  if (permissions.rh === ACCESS_NONE) {
    for (const key of Object.keys(actions)) actions[key] = false;
  }
  if (!Object.values(permissions).some((level) => level !== ACCESS_NONE)) {
    throw httpError(400, "Le rôle doit donner accès à au moins un module");
  }

  const duplicate = await one(
    "SELECT id FROM company_roles WHERE company_id = ? AND lower(name) = lower(?)",
    [companyId, name],
  );
  if (duplicate && duplicate.id !== exceptId) {
    throw httpError(409, "Un rôle porte déjà ce nom");
  }
  const customIds = new Set(
    (await listCustomPermissions(companyId)).map((perm) => String(perm.id)),
  );
  const custom = normalizeCustom(payload?.custom, customIds);
  return { name, description, permissions, actions, custom, grants };
}

export async function createCompanyRole(companyId, payload, audit) {
  const { name, description, permissions, actions, custom, grants } = await validateRolePayload(
    companyId,
    payload,
  );
  const { id } = await run(
    `INSERT INTO company_roles (company_id, name, description, permissions_json)
     VALUES (?, ?, ?, ?)`,
    [companyId, name, description, JSON.stringify({ ...permissions, actions, custom, grants })],
  );
  await audited(audit, "company_role_created", "Rôle entreprise créé", name);
  return mapRole(await getRoleRow(companyId, id), await loadCatalog(companyId));
}

export async function updateCompanyRole(companyId, roleId, payload, audit) {
  const existing = await getRoleRow(companyId, roleId);
  const { name, description, permissions, actions, custom, grants } = await validateRolePayload(
    companyId,
    payload,
    existing.id,
  );
  await run(
    `UPDATE company_roles
     SET name = ?, description = ?, permissions_json = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [
      name,
      description,
      JSON.stringify({ ...permissions, actions, custom, grants }),
      existing.id,
      companyId,
    ],
  );
  await audited(audit, "company_role_updated", "Rôle entreprise modifié", name);
  return mapRole(await getRoleRow(companyId, existing.id), await loadCatalog(companyId));
}

export async function deleteCompanyRole(companyId, roleId, audit) {
  const existing = await getRoleRow(companyId, roleId);
  if (Number(existing.users_count) > 0) {
    throw httpError(
      409,
      `Ce rôle est attribué à ${existing.users_count} utilisateur(s) : changez-leur de rôle avant de le supprimer`,
    );
  }
  await run("DELETE FROM company_roles WHERE id = ? AND company_id = ?", [
    existing.id,
    companyId,
  ]);
  await audited(audit, "company_role_deleted", "Rôle entreprise supprimé", existing.name);
}

// ─── Permissions personnalisées ───────────────────────────────────────────

function mapCustomPermission(row) {
  return {
    id: String(row.id),
    label: row.label,
    description: row.description || "",
    createdAt: row.created_at,
  };
}

const INHERITING_TYPES = [MOTHER, SUBSIDIARY];

/**
 * Entreprise propriétaire du dictionnaire : le siège pour tout un groupe,
 * l'entreprise elle-même quand elle est autonome.
 */
async function dictionaryOwner(companyId) {
  let current = await getCompanyRecord(companyId);
  const seen = new Set();
  while (current && INHERITING_TYPES.includes(current.company_type) && current.parent_id) {
    seen.add(Number(current.id));
    if (seen.has(Number(current.parent_id))) break;
    const parent = await getCompanyRecord(current.parent_id);
    if (!parent) break;
    current = parent;
  }
  return current || null;
}

async function assertDictionaryOwner(companyId) {
  const company = await getCompanyRecord(companyId);
  const type = company?.company_type || STANDALONE;
  if (type !== HOLDING && type !== STANDALONE) {
    throw httpError(403, "Seul l'administrateur du siège peut modifier le dictionnaire");
  }
}

/** Dictionnaire en vigueur pour une entreprise : `{ grants, modules }` ou null (tout permis). */
async function loadCatalog(companyId, owner = null) {
  const root = owner || (await dictionaryOwner(companyId));
  const ownerId = Number(root?.id ?? companyId);
  const row = await one(
    "SELECT catalog_json FROM company_permission_catalog WHERE company_id = ?",
    [ownerId],
  );
  if (!row) return null;
  let stored = {};
  try {
    stored = normalizeCatalog(JSON.parse(row.catalog_json || "{}"));
  } catch {
    stored = {};
  }
  // Les anciens enregistrements omettaient les modules désactivés chez le propriétaire.
  const modules = new Set(Object.keys(stored).map((key) => key.split(".")[0]));
  for (const key of await getAssignableModules(ownerId)) modules.add(key);
  return { grants: normalizeGrants(stored), modules };
}

/** Dictionnaire applicable et origine, pour l'écran et l'éditeur de rôles. */
export async function getDictionary(companyId) {
  const company = await getCompanyRecord(companyId);
  const owner = (await dictionaryOwner(companyId)) || company;
  const catalog = await loadCatalog(companyId, owner);
  const type = company?.company_type || STANDALONE;
  return {
    permissionCatalog: catalog?.grants ?? null,
    dictionary: {
      ownerName: owner?.name || "",
      inherited: INHERITING_TYPES.includes(type),
      editable: type === HOLDING || type === STANDALONE,
      groupWide: owner?.company_type === HOLDING,
      // Le siège règle aussi les modules que seules ses entités utilisent.
      modules: type === HOLDING ? [...COMPANY_PERMISSION_KEYS] : await getAssignableModules(companyId),
      coveredModules: catalog ? [...catalog.modules] : null,
    },
  };
}

export async function savePermissionCatalog(companyId, payload, audit) {
  await assertDictionaryOwner(companyId);
  const catalog = normalizeCatalog(payload?.catalog);
  await run(
    `INSERT INTO company_permission_catalog (company_id, catalog_json, updated_at)
     VALUES (?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(company_id) DO UPDATE SET
       catalog_json = excluded.catalog_json,
       updated_at = CURRENT_TIMESTAMP`,
    [companyId, JSON.stringify(catalog)],
  );
  await audited(audit, "company_permission_catalog_updated", "Dictionnaire de permissions modifié", "");
  return normalizeGrants(catalog);
}

/** Permissions du dictionnaire du siège, plus celles créées autrefois dans l'entreprise. */
export async function listCustomPermissions(companyId) {
  const owner = await dictionaryOwner(companyId);
  const rows = await many(
    "SELECT * FROM company_custom_permissions WHERE company_id IN (?, ?) ORDER BY lower(label)",
    [Number(owner?.id ?? companyId), Number(companyId)],
  );
  return rows.map(mapCustomPermission);
}

export async function createCustomPermission(companyId, payload, audit) {
  await assertDictionaryOwner(companyId);
  const label = String(payload?.label || "").trim().slice(0, 80);
  if (!label) throw httpError(400, "Le nom de la permission est requis");
  const description = String(payload?.description || "").trim().slice(0, 240);
  const duplicate = await one(
    "SELECT id FROM company_custom_permissions WHERE company_id = ? AND lower(label) = lower(?)",
    [companyId, label],
  );
  if (duplicate) throw httpError(409, "Une permission porte déjà ce nom");
  const { id } = await run(
    `INSERT INTO company_custom_permissions (company_id, label, description)
     VALUES (?, ?, ?)`,
    [companyId, label, description],
  );
  await audited(audit, "company_permission_created", "Permission personnalisée créée", label);
  const row = await one(
    "SELECT * FROM company_custom_permissions WHERE id = ? AND company_id = ?",
    [id, companyId],
  );
  return mapCustomPermission(row);
}

export async function deleteCustomPermission(companyId, permissionId, audit) {
  await assertDictionaryOwner(companyId);
  const row = await one(
    "SELECT * FROM company_custom_permissions WHERE id = ? AND company_id = ?",
    [Number(permissionId), companyId],
  );
  if (!row) throw httpError(404, "Permission introuvable");
  await run("DELETE FROM company_custom_permissions WHERE id = ? AND company_id = ?", [
    row.id,
    companyId,
  ]);

  const key = String(row.id);
  const roles = await many(
    `SELECT id, permissions_json FROM company_roles
     WHERE company_id = ?
        OR company_id IN (SELECT id FROM companies WHERE parent_id = ?)
        OR company_id IN (
          SELECT id FROM companies WHERE parent_id IN (SELECT id FROM companies WHERE parent_id = ?)
        )`,
    [companyId, companyId, companyId],
  );
  for (const role of roles) {
    let raw = {};
    try {
      raw = JSON.parse(role.permissions_json || "{}") || {};
    } catch {
      raw = {};
    }
    if (!raw.custom || !(key in raw.custom)) continue;
    delete raw.custom[key];
    await run("UPDATE company_roles SET permissions_json = ? WHERE id = ?", [
      JSON.stringify(raw),
      role.id,
    ]);
  }
  await audited(audit, "company_permission_deleted", "Permission personnalisée supprimée", row.label);
}

// ─── Utilisateurs ─────────────────────────────────────────────────────────

function mapUser(row) {
  const isMember = row.role === COMPANY_USER;
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    username: row.username,
    role: row.role,
    roleLabel: isMember ? row.role_name || "Sans rôle" : BUILTIN_ROLE_LABELS[row.role] || row.role,
    companyRoleId: row.company_role_id ?? null,
    status: row.status || "active",
    mustChangePassword: Boolean(row.must_change_password),
    createdAt: row.created_at,
    /** Gestionnaire créé via « Ajouter un utilisateur » — suspendre / supprimer OK. */
    editable: isMember,
    /** Admin / compte plateforme de l'entreprise — Modifier (profil) seulement. */
    isSystemAccount: !isMember,
  };
}

const USER_SELECT = `
  SELECT u.*, r.name AS role_name
  FROM users u
  LEFT JOIN company_roles r ON r.id = u.company_role_id AND r.company_id = u.company_id`;

export async function listCompanyUsers(companyId) {
  const placeholders = TEAM_ROLES.map(() => "?").join(", ");
  const rows = await many(
    `${USER_SELECT}
     WHERE u.company_id = ? AND u.role IN (${placeholders})
       AND u.id NOT IN (SELECT user_id FROM group_appointments)
     ORDER BY CASE WHEN u.role IN ('company_admin', 'admin') THEN 0 ELSE 1 END,
              lower(u.full_name)`,
    [companyId, ...TEAM_ROLES],
  );
  return rows.map(mapUser);
}

/** Les nominations du groupe ne se gèrent pas comme des comptes d'entreprise. */
async function assertNotGroupAppointment(userId) {
  const row = await one("SELECT user_id FROM group_appointments WHERE user_id = ?", [Number(userId)]);
  if (row) throw httpError(403, "Ce compte se gère depuis les nominations du groupe");
}

/** Gestionnaire créé par l'admin (suspendre / supprimer / reset). */
async function getMemberRow(companyId, userId) {
  const row = await one(`${USER_SELECT} WHERE u.id = ? AND u.company_id = ? AND u.role = ?`, [
    Number(userId),
    companyId,
    COMPANY_USER,
  ]);
  if (!row) throw httpError(404, "Utilisateur introuvable");
  await assertNotGroupAppointment(row.id);
  return row;
}

/** Tout compte d'équipe de l'entreprise (admin système inclus) — pour Modifier. */
async function getTeamUserRow(companyId, userId) {
  const placeholders = TEAM_ROLES.map(() => "?").join(", ");
  const row = await one(
    `${USER_SELECT}
     WHERE u.id = ? AND u.company_id = ? AND u.role IN (${placeholders})`,
    [Number(userId), companyId, ...TEAM_ROLES],
  );
  if (!row) throw httpError(404, "Utilisateur introuvable");
  await assertNotGroupAppointment(row.id);
  return row;
}

function cleanFullName(value) {
  const fullName = String(value || "").trim().slice(0, 120);
  if (!fullName) throw httpError(400, "Le nom complet est requis");
  return fullName;
}

async function cleanEmail(value, exceptUserId = null) {
  const email = String(value || "").trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) throw httpError(400, "L'adresse e-mail est invalide");
  const taken = await one("SELECT id FROM users WHERE lower(email) = ?", [email]);
  if (taken && taken.id !== exceptUserId) {
    throw httpError(409, "Un compte existe déjà avec cet e-mail");
  }
  return email;
}

async function uniqueUsername(email) {
  const base =
    email.split("@")[0].replace(/[^a-z0-9._-]/gi, "").toLowerCase().slice(0, 40) || "gestionnaire";
  let candidate = base;
  for (
    let suffix = 1;
    await one("SELECT 1 FROM users WHERE username = ?", [candidate]);
    suffix += 1
  ) {
    candidate = `${base}${suffix}`;
  }
  return candidate;
}

async function deliverCredentials(companyId, row, temporaryPassword) {
  const company = await getCompanyRecord(companyId);
  const mail = await sendStaffCredentialsEmail({
    to: row.email,
    fullName: row.full_name,
    username: row.username,
    temporaryPassword,
    companyName: company?.name,
    roleName: row.role_name,
    userId: row.id,
    tokenVersion: Number(row.token_version || 0),
  });
  return {
    email: row.email,
    username: row.username,
    temporaryPassword: motDePasseSansMessagerie(mail, temporaryPassword),
    emailSent: mail.sent,
    emailSimulated: Boolean(mail.simulated),
    emailError: mail.error || null,
  };
}

export async function createCompanyUser(companyId, payload, audit) {
  const fullName = cleanFullName(payload?.fullName);
  const email = await cleanEmail(payload?.email);
  if (payload?.roleId == null || payload.roleId === "") {
    throw httpError(400, "Choisissez un rôle pour cet utilisateur");
  }
  const role = await getRoleRow(companyId, payload.roleId);

  const temporaryPassword = generateTemporaryPassword();
  const username = await uniqueUsername(email);
  const { id } = await run(
    `INSERT INTO users (username, email, password_hash, role, company_id, company_role_id, full_name, must_change_password)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      username,
      email,
      bcrypt.hashSync(temporaryPassword, 10),
      COMPANY_USER,
      companyId,
      role.id,
      fullName,
    ],
  );

  const row = await getMemberRow(companyId, id);
  await audited(audit, "account_created", "Compte gestionnaire créé", `${fullName} (${role.name})`);
  return {
    user: mapUser(row),
    account: await deliverCredentials(companyId, row, temporaryPassword),
  };
}

export async function updateCompanyUser(companyId, userId, payload, audit) {
  const existing = await getTeamUserRow(companyId, userId);
  const isMember = existing.role === COMPANY_USER;
  const fullName =
    payload?.fullName != null ? cleanFullName(payload.fullName) : existing.full_name;
  const email =
    payload?.email != null ? await cleanEmail(payload.email, existing.id) : existing.email;

  // Compte système : nom + e-mail de connexion uniquement (pas de changement de rôle).
  if (!isMember) {
    await run(
      `UPDATE users SET full_name = ?, email = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [fullName, email, existing.id],
    );
    await audited(audit, "account_updated", "Compte administrateur modifié", fullName);
    return mapUser(await getTeamUserRow(companyId, existing.id));
  }

  const roleId =
    payload?.roleId != null
      ? (await getRoleRow(companyId, payload.roleId)).id
      : existing.company_role_id;

  await run(
    `UPDATE users SET full_name = ?, email = ?, company_role_id = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [fullName, email, roleId, existing.id],
  );
  await audited(audit, "account_updated", "Compte gestionnaire modifié", fullName);
  return mapUser(await getMemberRow(companyId, existing.id));
}

export async function setCompanyUserStatus(companyId, userId, status, audit) {
  const existing = await getMemberRow(companyId, userId);
  if (!["active", "disabled"].includes(status)) {
    throw httpError(400, "Statut invalide");
  }
  // Désactiver coupe aussi les sessions ouvertes.
  await run(
    `UPDATE users SET status = ?,
       token_version = COALESCE(token_version, 0) + CASE WHEN ? = 'disabled' THEN 1 ELSE 0 END,
       updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [status, status, existing.id],
  );
  await audited(
    audit,
    "account_status",
    status === "disabled" ? "Compte gestionnaire désactivé" : "Compte gestionnaire réactivé",
    existing.full_name,
  );
  return mapUser(await getMemberRow(companyId, existing.id));
}

export async function resetCompanyUserPassword(companyId, userId, audit) {
  const existing = await getMemberRow(companyId, userId);
  const temporaryPassword = generateTemporaryPassword();
  await run(
    `UPDATE users SET password_hash = ?, must_change_password = 1,
       token_version = COALESCE(token_version, 0) + 1, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [bcrypt.hashSync(temporaryPassword, 10), existing.id],
  );
  await audited(audit, "password_reset", "Mot de passe gestionnaire réinitialisé", existing.full_name);
  const refreshed = await getMemberRow(companyId, existing.id);
  return {
    user: mapUser(refreshed),
    account: await deliverCredentials(companyId, refreshed, temporaryPassword),
  };
}

export async function deleteCompanyUser(companyId, userId, audit) {
  const existing = await getMemberRow(companyId, userId);
  await run("DELETE FROM users WHERE id = ?", [existing.id]);
  await audited(audit, "account_deleted", "Compte gestionnaire supprimé", existing.full_name);
}

// ─── Droits effectifs ─────────────────────────────────────────────────────

/** Rôle et droits d'un gestionnaire (COMPANY_USER). Sans rôle : aucun accès. */
export async function getCompanyUserAccess(userId) {
  const { getAppointmentByUserId } = await import("./groupAppointmentService.js");
  const appointment = await getAppointmentByUserId(userId);
  if (appointment) {
    return {
      roleId: null,
      roleName: appointment.label,
      roleDescription: "",
      permissions: appointment.permissions,
      actions: appointment.actions,
      grants: {},
      appointment,
    };
  }
  const row = await one(
    `SELECT r.id, r.company_id, r.name, r.description, r.permissions_json
     FROM users u
     JOIN company_roles r ON r.id = u.company_role_id AND r.company_id = u.company_id
     WHERE u.id = ?`,
    [Number(userId)],
  );
  const catalog = row ? await loadCatalog(row.company_id) : null;
  const { permissions, actions, grants } = parseRoleJson(row?.permissions_json, catalog);
  return {
    roleId: row?.id ?? null,
    roleName: row?.name ?? null,
    roleDescription: row?.description ?? null,
    permissions: row ? permissions : normalizePermissions({}),
    actions: row ? actions : normalizeActions({}, {}),
    grants: row ? grants : {},
    appointment: null,
  };
}
