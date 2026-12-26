import bcrypt from "bcryptjs";
import { many, one, run, tx } from "../db/client.js";
import {
  ACCESS_NONE,
  ACCESS_READ,
  ACCESS_WRITE,
  DEFAULT_COMPANY_MODULES,
  GIE_ASSIGNABLE_ROLES,
  GIE_ROLE_LABELS,
  PLATFORM_ADMIN_MODULE_KEYS,
  PLATFORM_FULL_ACCESS_ROLES,
  PLATFORM_STAFF_ROLES,
  SUPER_ADMIN,
  defaultPermissionsForRole,
} from "../constants/roles.js";
import {
  DEFAULT_QUOTA_TOLERANCE_PCT,
  DEFAULT_QUOTA_WARN_PCT,
  normalizeTolerancePct,
  normalizeWarnPct,
} from "../domain/headcount.js";
import { generateTemporaryPassword } from "../utils/password.js";
import { listActivityLogs, logActivity } from "./activityService.js";
import { motDePasseSansMessagerie, sendStaffCredentialsEmail } from "./mailService.js";

const COMPANY_STAFF_ROLES = ["company_admin", "admin", "rh_manager", "company_user"];
const sharedClient = { many, one, run };

function findUserByEmail(email) {
  return one("SELECT id FROM users WHERE lower(email) = lower(?)", [
    String(email || "").trim(),
  ]);
}

function findUserByUsername(username) {
  return one("SELECT id FROM users WHERE lower(username) = lower(?)", [
    String(username || "").trim(),
  ]);
}

async function buildUniqueUsername(email) {
  const localPart = String(email).split("@")[0] || "";
  const base =
    localPart.replace(/[^a-z0-9._-]/gi, "").toLowerCase().slice(0, 40) ||
    "gie";

  let candidate = base;
  let suffix = 1;
  while (await findUserByUsername(candidate)) {
    candidate = `${base}${suffix}`;
    suffix += 1;
  }
  return candidate;
}

async function countSuperAdmins({ activeOnly = false } = {}) {
  const row = await one(
    `SELECT COUNT(*) AS n FROM users
     WHERE role = ?${activeOnly ? " AND COALESCE(status, 'active') = 'active'" : ""}`,
    [SUPER_ADMIN],
  );
  return row?.n ?? 0;
}

function normalizePermissionsInput(role, permissionsInput) {
  const defaults = defaultPermissionsForRole(role);
  const incoming =
    permissionsInput && typeof permissionsInput === "object"
      ? permissionsInput
      : {};

  const normalized = {};
  for (const key of PLATFORM_ADMIN_MODULE_KEYS) {
    const value = incoming[key] ?? defaults[key] ?? ACCESS_NONE;
    if (value === ACCESS_READ || value === ACCESS_WRITE) {
      normalized[key] = value;
    } else {
      normalized[key] = ACCESS_NONE;
    }
  }

  if (PLATFORM_FULL_ACCESS_ROLES.includes(role)) {
    for (const key of PLATFORM_ADMIN_MODULE_KEYS) {
      normalized[key] = ACCESS_WRITE;
    }
  }

  return normalized;
}

async function saveUserPermissions(db, userId, permissions) {
  await db.run("DELETE FROM platform_user_permissions WHERE user_id = ?", [userId]);
  for (const [moduleKey, accessLevel] of Object.entries(permissions || {})) {
    if (
      !PLATFORM_ADMIN_MODULE_KEYS.includes(moduleKey) ||
      (accessLevel !== ACCESS_READ && accessLevel !== ACCESS_WRITE)
    ) {
      continue;
    }
    await db.run(
      `INSERT INTO platform_user_permissions (user_id, module_key, access_level)
       VALUES (?, ?, ?)`,
      [userId, moduleKey, accessLevel],
    );
  }
}

export async function getUserPermissionsMap(userId, db = sharedClient) {
  const rows = await db.many(
    `SELECT module_key AS "moduleKey", access_level AS "accessLevel"
     FROM platform_user_permissions WHERE user_id = ?`,
    [Number(userId)],
  );

  const map = Object.fromEntries(
    PLATFORM_ADMIN_MODULE_KEYS.map((k) => [k, ACCESS_NONE]),
  );
  for (const row of rows) {
    if (PLATFORM_ADMIN_MODULE_KEYS.includes(row.moduleKey)) {
      map[row.moduleKey] = row.accessLevel;
    }
  }
  return map;
}

function mapGieUser(row, permissions) {
  const perms = PLATFORM_FULL_ACCESS_ROLES.includes(row.role)
    ? Object.fromEntries(
        PLATFORM_ADMIN_MODULE_KEYS.map((k) => [k, ACCESS_WRITE]),
      )
    : permissions ||
      Object.fromEntries(
        PLATFORM_ADMIN_MODULE_KEYS.map((k) => [k, ACCESS_NONE]),
      );

  return {
    id: String(row.id),
    username: row.username,
    email: row.email,
    role: row.role,
    roleLabel: GIE_ROLE_LABELS[row.role] || row.role,
    fullName: row.fullName,
    status: row.status || "active",
    createdAt: row.createdAt,
    updatedAt: row.updatedAt || null,
    permissions: perms,
  };
}

function selectGieUserRow(id, db = sharedClient) {
  return db.one(
    `
      SELECT id, username, email, role, full_name AS "fullName",
             COALESCE(status, 'active') AS status,
             COALESCE(token_version, 0) AS token_version,
             created_at AS "createdAt", updated_at AS "updatedAt"
      FROM users WHERE id = ?
    `,
    [Number(id)],
  );
}

export async function listCompanyAccounts() {
  const rows = await many(
    `
      SELECT u.id, u.username, u.email, u.role, u.full_name AS "fullName",
             u.company_id AS "companyId", u.created_at AS "createdAt",
             COALESCE(u.must_change_password, 0) AS "mustChangePassword",
             COALESCE(u.status, 'active') AS status,
             c.name AS "companyName", c.status AS "companyStatus"
      FROM users u
      LEFT JOIN companies c ON c.id = u.company_id
      WHERE u.role IN (${COMPANY_STAFF_ROLES.map(() => "?").join(", ")})
      ORDER BY u.created_at DESC, u.id DESC
    `,
    COMPANY_STAFF_ROLES,
  );

  return rows.map((r) => ({
    id: String(r.id),
    username: r.username,
    email: r.email,
    role: r.role,
    fullName: r.fullName,
    companyId: r.companyId,
    companyName: r.companyName || "—",
    companyStatus: r.companyStatus,
    status: r.status,
    mustChangePassword: Boolean(Number(r.mustChangePassword)),
    createdAt: r.createdAt,
  }));
}

export async function listGieUsers() {
  const placeholders = PLATFORM_STAFF_ROLES.map(() => "?").join(", ");
  const rows = await many(
    `
      SELECT id, username, email, role, full_name AS "fullName",
             COALESCE(status, 'active') AS status,
             created_at AS "createdAt", updated_at AS "updatedAt"
      FROM users WHERE role IN (${placeholders})
      ORDER BY
        CASE role
          WHEN 'super_admin' THEN 0
          WHEN 'gie_ops' THEN 1
          WHEN 'gie_finance' THEN 2
          WHEN 'gie_support' THEN 3
          ELSE 9
        END,
        id ASC
    `,
    PLATFORM_STAFF_ROLES,
  );

  const users = [];
  for (const row of rows) {
    users.push(mapGieUser(row, await getUserPermissionsMap(row.id)));
  }
  return users;
}

export async function getGieUserById(userId) {
  const row = await selectGieUserRow(userId);
  if (!row || !PLATFORM_STAFF_ROLES.includes(row.role)) {
    return null;
  }
  return mapGieUser(row, await getUserPermissionsMap(row.id));
}

/**
 * Crée un compte staff plateforme (sans company_id).
 * Réservé au super-admin côté route.
 */
export async function createGieUser(payload, audit = {}) {
  const fullName = String(payload.fullName || "").trim();
  const email = String(payload.email || "").trim().toLowerCase();
  const role = String(payload.role || "").trim();
  const permissions = normalizePermissionsInput(role, payload.permissions);

  if (!fullName) {
    const err = new Error("Le nom complet est requis");
    err.status = 400;
    throw err;
  }
  if (!email || !email.includes("@")) {
    const err = new Error("Un e-mail valide est requis");
    err.status = 400;
    throw err;
  }
  if (!GIE_ASSIGNABLE_ROLES.includes(role)) {
    const err = new Error("Rôle invalide");
    err.status = 400;
    throw err;
  }
  if (await findUserByEmail(email)) {
    const err = new Error("Un compte existe déjà avec cet e-mail");
    err.status = 409;
    throw err;
  }

  const username = await buildUniqueUsername(email);
  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = bcrypt.hashSync(temporaryPassword, 10);

  const user = await tx(async (db) => {
    const { id } = await db.run(
      `
        INSERT INTO users (username, email, password_hash, role, company_id, full_name, status, must_change_password)
        VALUES (?, ?, ?, ?, NULL, ?, 'active', 1)
      `,
      [username, email, passwordHash, role, fullName],
    );
    await saveUserPermissions(db, id, permissions);
    return selectGieUserRow(id, db);
  });

  await logActivity({
    type: "account_created",
    label: "Compte créé",
    detail: `${fullName} (${role})`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  const roleLabel = GIE_ROLE_LABELS[role] || role;
  const mail = await sendStaffCredentialsEmail({
    to: email,
    fullName,
    username,
    temporaryPassword,
    companyName: "GIE Platform",
    roleName: roleLabel,
    userId: user.id,
    tokenVersion: Number(user.token_version || 0),
  });

  return {
    user: mapGieUser(user, permissions),
    account: {
      email,
      username,
      temporaryPassword: motDePasseSansMessagerie(mail, temporaryPassword),
      fullName,
      role,
      roleLabel,
      emailSent: Boolean(mail.sent),
      emailSimulated: Boolean(mail.simulated),
      emailError: mail.error || null,
    },
  };
}

export async function updateGieUser(userId, payload) {
  const id = Number(userId);
  const existing = await selectGieUserRow(id);
  if (!existing || !PLATFORM_STAFF_ROLES.includes(existing.role)) {
    const err = new Error("Utilisateur introuvable");
    err.status = 404;
    throw err;
  }

  const fullName =
    payload.fullName != null
      ? String(payload.fullName).trim()
      : existing.fullName;
  const email =
    payload.email != null
      ? String(payload.email).trim().toLowerCase()
      : existing.email;
  const role =
    payload.role != null ? String(payload.role).trim() : existing.role;

  if (!fullName) {
    const err = new Error("Le nom complet est requis");
    err.status = 400;
    throw err;
  }
  if (!email || !email.includes("@")) {
    const err = new Error("Un e-mail valide est requis");
    err.status = 400;
    throw err;
  }
  if (!GIE_ASSIGNABLE_ROLES.includes(role)) {
    const err = new Error("Rôle invalide");
    err.status = 400;
    throw err;
  }

  const emailConflict = await findUserByEmail(email);
  if (emailConflict && emailConflict.id !== id) {
    const err = new Error("Un compte existe déjà avec cet e-mail");
    err.status = 409;
    throw err;
  }

  if (existing.role === SUPER_ADMIN && role !== SUPER_ADMIN) {
    if ((await countSuperAdmins()) <= 1) {
      const err = new Error(
        "Impossible de retirer le rôle du dernier super-administrateur",
      );
      err.status = 400;
      throw err;
    }
  }

  const permissions = normalizePermissionsInput(role, payload.permissions);

  await tx(async (db) => {
    await db.run(
      `
      UPDATE users
      SET full_name = ?, email = ?, role = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `,
      [fullName, email, role, id],
    );
    await saveUserPermissions(db, id, permissions);
  });

  return getGieUserById(id);
}

export async function updateGieUserStatus(userId, status, actorId) {
  const id = Number(userId);
  const next = status === "disabled" ? "disabled" : "active";

  if (Number(actorId) === id && next === "disabled") {
    const err = new Error("Vous ne pouvez pas désactiver votre propre compte");
    err.status = 400;
    throw err;
  }

  const existing = await selectGieUserRow(id);
  if (!existing || !PLATFORM_STAFF_ROLES.includes(existing.role)) {
    const err = new Error("Utilisateur introuvable");
    err.status = 404;
    throw err;
  }

  if (existing.role === SUPER_ADMIN && next === "disabled") {
    if ((await countSuperAdmins({ activeOnly: true })) <= 1) {
      const err = new Error(
        "Impossible de désactiver le dernier super-administrateur actif",
      );
      err.status = 400;
      throw err;
    }
  }

  await run(
    `UPDATE users SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [next, id],
  );

  return getGieUserById(id);
}

export async function deleteGieUser(userId, actorId) {
  const id = Number(userId);
  if (!id || Number.isNaN(id)) {
    const err = new Error("Identifiant invalide");
    err.status = 400;
    throw err;
  }
  if (Number(actorId) === id) {
    const err = new Error("Vous ne pouvez pas supprimer votre propre compte");
    err.status = 400;
    throw err;
  }

  const row = await one("SELECT id, role FROM users WHERE id = ?", [id]);
  if (!row || !PLATFORM_STAFF_ROLES.includes(row.role)) {
    const err = new Error("Utilisateur introuvable");
    err.status = 404;
    throw err;
  }

  if (row.role === SUPER_ADMIN) {
    if ((await countSuperAdmins()) <= 1) {
      const err = new Error(
        "Impossible de supprimer le dernier super-administrateur",
      );
      err.status = 400;
      throw err;
    }
  }

  await tx(async (db) => {
    await db.run("DELETE FROM platform_user_permissions WHERE user_id = ?", [id]);
    await db.run("DELETE FROM users WHERE id = ?", [id]);
  });

  return { id: String(id), deleted: true };
}

export async function getModulesOverview() {
  const companiesCount = (await one("SELECT COUNT(*) AS n FROM companies"))?.n ?? 0;

  const rows = await many(
    `
      SELECT module_key AS "moduleKey",
             SUM(CASE WHEN enabled = 1 THEN 1 ELSE 0 END) AS "enabledCount",
             COUNT(*) AS "totalAssignments"
      FROM company_modules
      GROUP BY module_key
      ORDER BY module_key
    `,
  );

  const byKey = Object.fromEntries(
    DEFAULT_COMPANY_MODULES.map((key) => [
      key,
      { moduleKey: key, enabledCount: 0, totalAssignments: companiesCount },
    ]),
  );

  for (const row of rows) {
    byKey[row.moduleKey] = {
      moduleKey: row.moduleKey,
      enabledCount: row.enabledCount,
      totalAssignments: companiesCount,
    };
  }

  return {
    companiesCount,
    modules: DEFAULT_COMPANY_MODULES.map((key) => byKey[key]),
  };
}

export function getActivityLog(limit = 50) {
  return listActivityLogs(limit);
}

export const DEFAULT_KPPAY = {
  id: "gw-kppay",
  nom: "KPPAY",
  canal: "En ligne",
  hebergement: "Intégrée",
  devises: "USD, EUR, XOF",
  statut: "Actif",
  lienBase: "https://pay.kppay.ci/checkout",
};

export const DEFAULT_PLATFORM_EXTRAS = {
  supportPhone: "",
  publicUrl: "",
  timezone: "Africa/Abidjan",
  locale: "fr-FR",
  defaultCurrency: "XOF",
  allowPublicRegistration: true,
  notifyNewApplications: true,
  notifyEmail: "",
  maintenanceMode: false,
  maintenanceMessage:
    "La plateforme est temporairement en maintenance. Réessayez plus tard.",
  sessionTimeoutMinutes: 480,
  requireStrongPasswords: true,
  employeeQuotaTolerancePct: DEFAULT_QUOTA_TOLERANCE_PCT,
  employeeQuotaWarnPct: DEFAULT_QUOTA_WARN_PCT,
};

export function normalizePlatformExtras(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const timeout = Number(src.sessionTimeoutMinutes);
  return {
    supportPhone: String(src.supportPhone || "").trim(),
    publicUrl: String(src.publicUrl || "").trim(),
    timezone:
      String(src.timezone || DEFAULT_PLATFORM_EXTRAS.timezone).trim() ||
      DEFAULT_PLATFORM_EXTRAS.timezone,
    locale:
      String(src.locale || DEFAULT_PLATFORM_EXTRAS.locale).trim() ||
      DEFAULT_PLATFORM_EXTRAS.locale,
    defaultCurrency:
      String(src.defaultCurrency || DEFAULT_PLATFORM_EXTRAS.defaultCurrency)
        .trim()
        .toUpperCase() || DEFAULT_PLATFORM_EXTRAS.defaultCurrency,
    allowPublicRegistration: src.allowPublicRegistration !== false,
    notifyNewApplications: src.notifyNewApplications !== false,
    notifyEmail: String(src.notifyEmail || "").trim(),
    maintenanceMode: Boolean(src.maintenanceMode),
    maintenanceMessage:
      String(
        src.maintenanceMessage || DEFAULT_PLATFORM_EXTRAS.maintenanceMessage,
      ).trim() || DEFAULT_PLATFORM_EXTRAS.maintenanceMessage,
    sessionTimeoutMinutes: Number.isFinite(timeout)
      ? Math.min(10080, Math.max(15, Math.round(timeout)))
      : DEFAULT_PLATFORM_EXTRAS.sessionTimeoutMinutes,
    requireStrongPasswords: src.requireStrongPasswords !== false,
    employeeQuotaTolerancePct: normalizeTolerancePct(
      src.employeeQuotaTolerancePct ?? DEFAULT_QUOTA_TOLERANCE_PCT,
    ),
    employeeQuotaWarnPct: normalizeWarnPct(src.employeeQuotaWarnPct ?? DEFAULT_QUOTA_WARN_PCT),
  };
}

function readExtrasFromRow(row) {
  if (!row?.settingsJson) return normalizePlatformExtras(DEFAULT_PLATFORM_EXTRAS);
  try {
    return normalizePlatformExtras(JSON.parse(row.settingsJson));
  } catch {
    return normalizePlatformExtras(DEFAULT_PLATFORM_EXTRAS);
  }
}

export function normalizeKppay(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    id: "gw-kppay",
    nom: "KPPAY",
    canal: String(src.canal || DEFAULT_KPPAY.canal).trim() || DEFAULT_KPPAY.canal,
    hebergement: src.hebergement === "Hébergée" ? "Hébergée" : "Intégrée",
    devises:
      String(src.devises || DEFAULT_KPPAY.devises).trim() || DEFAULT_KPPAY.devises,
    statut: src.statut === "Inactif" ? "Inactif" : "Actif",
    lienBase: String(src.lienBase || "").trim(),
  };
}

function readKppayFromRow(row) {
  if (!row?.kppayJson) return normalizeKppay(DEFAULT_KPPAY);
  try {
    return normalizeKppay(JSON.parse(row.kppayJson));
  } catch {
    return normalizeKppay(DEFAULT_KPPAY);
  }
}

export async function getKppaySettings() {
  const row = await one(
    `SELECT kppay_json AS "kppayJson" FROM platform_settings WHERE id = 1`,
  );
  return readKppayFromRow(row);
}

export async function updateKppaySettings(payload) {
  const next = normalizeKppay(payload);
  if (next.hebergement === "Hébergée" && !next.lienBase) {
    const err = new Error("L’URL hébergée KPPAY est requise.");
    err.status = 400;
    throw err;
  }
  await run(
    `
    UPDATE platform_settings
    SET kppay_json = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = 1
  `,
    [JSON.stringify(next)],
  );
  return getKppaySettings();
}

export async function getPlatformSettings() {
  const row = await one(
    `SELECT platform_name AS "platformName", support_email AS "supportEmail",
            default_modules AS "defaultModules", kppay_json AS "kppayJson",
            settings_json AS "settingsJson", updated_at AS "updatedAt"
     FROM platform_settings WHERE id = 1`,
  );

  let defaultModules = ["rh"];
  try {
    defaultModules = JSON.parse(row?.defaultModules || '["rh"]');
  } catch {
    defaultModules = ["rh"];
  }
  if (!Array.isArray(defaultModules) || defaultModules.length === 0) {
    defaultModules = ["rh"];
  }
  defaultModules = defaultModules.filter((m) =>
    DEFAULT_COMPANY_MODULES.includes(m),
  );
  if (defaultModules.length === 0) defaultModules = ["rh"];

  return {
    platformName: row?.platformName || "GIE Platform",
    supportEmail: row?.supportEmail || "",
    defaultModules,
    extras: readExtrasFromRow(row),
    kppay: readKppayFromRow(row),
    updatedAt: row?.updatedAt,
  };
}

export async function updatePlatformSettings(payload) {
  const current = await getPlatformSettings();
  const platformName = String(
    payload.platformName ?? current.platformName ?? "",
  ).trim();
  const supportEmail = String(
    payload.supportEmail ?? current.supportEmail ?? "",
  ).trim();
  const defaultModules = Array.isArray(payload.defaultModules)
    ? payload.defaultModules.filter((m) => DEFAULT_COMPANY_MODULES.includes(m))
    : current.defaultModules;
  const extras = normalizePlatformExtras({
    ...current.extras,
    ...(payload.extras && typeof payload.extras === "object"
      ? payload.extras
      : {}),
  });

  if (!platformName) {
    const err = new Error("Le nom de la plateforme est requis");
    err.status = 400;
    throw err;
  }

  const modulesToSave =
    Array.isArray(defaultModules) && defaultModules.length > 0
      ? defaultModules
      : ["rh"];

  await run(
    `
    UPDATE platform_settings
    SET platform_name = ?, support_email = ?, default_modules = ?,
        settings_json = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = 1
  `,
    [
      platformName,
      supportEmail,
      JSON.stringify(modulesToSave),
      JSON.stringify(extras),
    ],
  );

  return getPlatformSettings();
}

export async function updateDefaultModules(modules) {
  return updatePlatformSettings({ ...(await getPlatformSettings()), defaultModules: modules });
}
