import bcrypt from "bcryptjs";
import { many, one, run, tx } from "../db/client.js";
import {
  DEFAULT_COMPANY_MODULES,
  COMPANY_ADMIN,
  PLATFORM_STAFF_ROLES,
} from "../constants/roles.js";
import {
  STANDALONE,
  HOLDING,
  SUBSIDIARY,
  COMPANY_TYPES,
} from "../constants/companyTypes.js";
import { suggestMatriculePrefix } from "../utils/matricule.js";
import { generateTemporaryPassword } from "../utils/password.js";
import { ensureCompanySettings, getCompanySettings } from "./companySettingsService.js";
import { countPendingApplications } from "./applicationsService.js";
import { logActivity } from "./activityService.js";

/*
 * Les fonctions qui acceptent `db` peuvent s'exécuter dans la transaction de
 * l'appelant (client issu de `tx()`) ; par défaut, client partagé.
 */
const sharedClient = { many, one, run };

function slugify(name) {
  return String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "entreprise";
}

async function uniqueSlug(db, base) {
  let slug = base;
  let n = 1;
  while (await db.one("SELECT id FROM companies WHERE slug = ?", [slug])) {
    slug = `${base}-${n}`;
    n += 1;
  }
  return slug;
}

function resolveCompanyType(payload) {
  if (payload.companyType && COMPANY_TYPES.includes(payload.companyType)) {
    return payload.companyType;
  }
  if (payload.groupMode === true || payload.isHolding === true) {
    return HOLDING;
  }
  if (payload.parentId != null && payload.parentId !== "") {
    return SUBSIDIARY;
  }
  return STANDALONE;
}

function mapCompanyRow(row, modules = [], extras = {}) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    status: row.status,
    companyType: row.company_type || STANDALONE,
    parentId: row.parent_id ?? null,
    country: row.country ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    modules,
    employesCount: row.employesCount ?? 0,
    usersCount: row.usersCount ?? 0,
    ...extras,
  };
}

async function getCompanyModules(db, companyId) {
  const rows = await db.many(
    `SELECT module_key AS "moduleKey", enabled FROM company_modules WHERE company_id = ? ORDER BY module_key`,
    [companyId],
  );

  const byKey = Object.fromEntries(
    rows.map((r) => [r.moduleKey, Boolean(r.enabled)]),
  );

  return DEFAULT_COMPANY_MODULES.map((moduleKey) => ({
    moduleKey,
    enabled: Boolean(byKey[moduleKey]),
  }));
}

async function getParentInfo(db, parentId) {
  if (!parentId) return null;
  const parent = await db.one(
    "SELECT id, name, slug, company_type FROM companies WHERE id = ?",
    [Number(parentId)],
  );
  if (!parent) return null;
  return {
    id: parent.id,
    name: parent.name,
    slug: parent.slug,
    companyType: parent.company_type,
  };
}

function listSubsidiaryRows(db, parentId) {
  return db.many(
    `
    SELECT c.*,
      (SELECT COUNT(*) FROM employes e WHERE e.company_id = c.id) AS "employesCount",
      (SELECT COUNT(*) FROM users u WHERE u.company_id = c.id) AS "usersCount"
    FROM companies c
    WHERE c.parent_id = ? AND c.company_type = 'subsidiary'
      AND c.deleted_at IS NULL
    ORDER BY c.name ASC
  `,
    [Number(parentId)],
  );
}

export function getCompanyRecord(companyId) {
  return one("SELECT * FROM companies WHERE id = ?", [Number(companyId)]);
}

export async function isHoldingCompany(companyId) {
  const row = await getCompanyRecord(companyId);
  return row?.company_type === HOLDING;
}

export async function isSubsidiaryOf(holdingId, subsidiaryId) {
  const row = await one(
    `SELECT id FROM companies WHERE id = ? AND parent_id = ? AND company_type = 'subsidiary'`,
    [Number(subsidiaryId), Number(holdingId)],
  );
  return Boolean(row);
}

export async function countSubsidiaries(holdingId) {
  const row = await one(
    `SELECT COUNT(*) AS n FROM companies WHERE parent_id = ? AND company_type = 'subsidiary' AND deleted_at IS NULL`,
    [Number(holdingId)],
  );
  return row?.n ?? 0;
}

/** Vue groupe : siège (holding), avec ou sans filiale enregistrée. */
export async function hasGroupView(companyId) {
  const record = await getCompanyRecord(companyId);
  return record?.company_type === HOLDING;
}

export async function listCompanies(filters = {}) {
  const { parentId, companyType, topLevel } = filters;

  let sql = `
    SELECT c.*,
      (SELECT COUNT(*) FROM employes e WHERE e.company_id = c.id) AS "employesCount",
      (SELECT COUNT(*) FROM users u WHERE u.company_id = c.id) AS "usersCount"
    FROM companies c
    WHERE c.deleted_at IS NULL
  `;
  const params = [];

  if (parentId != null && parentId !== "") {
    sql += " AND c.parent_id = ?";
    params.push(Number(parentId));
  }
  if (companyType) {
    sql += " AND c.company_type = ?";
    params.push(companyType);
  }
  // Liste principale : entreprises autonomes et sièges ; les filiales s'affichent dans leur siège.
  if (topLevel) {
    sql += " AND COALESCE(c.company_type, '') <> ?";
    params.push(SUBSIDIARY);
  }

  sql += " ORDER BY c.created_at DESC, c.id DESC";

  const rows = await many(sql, params);

  const companies = [];
  for (const row of rows) {
    const parent = await getParentInfo(sharedClient, row.parent_id);
    const subsidiariesCount =
      row.company_type === HOLDING ? await countSubsidiaries(row.id) : 0;

    companies.push(
      mapCompanyRow(row, await getCompanyModules(sharedClient, row.id), {
        parent,
        subsidiariesCount,
      }),
    );
  }
  return companies;
}

export async function getCompanyById(id, db = sharedClient) {
  const row = await db.one(
    `
    SELECT c.*,
      (SELECT COUNT(*) FROM employes e WHERE e.company_id = c.id) AS "employesCount",
      (SELECT COUNT(*) FROM users u WHERE u.company_id = c.id) AS "usersCount"
    FROM companies c WHERE c.id = ? AND c.deleted_at IS NULL
  `,
    [Number(id)],
  );

  if (!row) return null;

  const settings = await getCompanySettings(row.id, db);
  const adminUser = await db.one(
    `SELECT id, username, email, full_name AS "fullName", role, created_at AS "createdAt"
     FROM users WHERE company_id = ? AND role IN ('company_admin', 'admin')
     ORDER BY id ASC LIMIT 1`,
    [row.id],
  );

  const parent = await getParentInfo(db, row.parent_id);
  const subsidiaries = [];
  if (row.company_type === HOLDING) {
    for (const sub of await listSubsidiaryRows(db, row.id)) {
      subsidiaries.push(mapCompanyRow(sub, await getCompanyModules(db, sub.id)));
    }
  }

  return {
    ...mapCompanyRow(row, await getCompanyModules(db, row.id), {
      parent,
      subsidiaries,
      subsidiariesCount: subsidiaries.length,
    }),
    settings,
    adminAccount: adminUser
      ? {
          id: String(adminUser.id),
          username: adminUser.username,
          email: adminUser.email,
          fullName: adminUser.fullName,
          role: adminUser.role,
          createdAt: adminUser.createdAt,
        }
      : null,
  };
}

async function countRows(sql, params = []) {
  return (await one(sql, params)).n;
}

export async function getPlatformStats() {
  const companies = await countRows(
    "SELECT COUNT(*) AS n FROM companies WHERE deleted_at IS NULL AND COALESCE(company_type, '') <> ?",
    [SUBSIDIARY],
  );
  const employes = await countRows("SELECT COUNT(*) AS n FROM employes");
  const users = await countRows(
    "SELECT COUNT(*) AS n FROM users WHERE role != 'super_admin'",
  );
  const active = await countRows(
    "SELECT COUNT(*) AS n FROM companies WHERE status = 'active' AND deleted_at IS NULL AND COALESCE(company_type, '') <> ?",
    [SUBSIDIARY],
  );
  const holdings = await countRows(
    "SELECT COUNT(*) AS n FROM companies WHERE company_type = 'holding' AND deleted_at IS NULL",
  );
  const subsidiaries = await countRows(
    "SELECT COUNT(*) AS n FROM companies WHERE company_type = 'subsidiary' AND deleted_at IS NULL",
  );
  const gieUsers = await countRows(
    `SELECT COUNT(*) AS n FROM users WHERE role IN (${PLATFORM_STAFF_ROLES.map(() => "?").join(",")})`,
    PLATFORM_STAFF_ROLES,
  );

  // Pas encore de facturation contrats en base — exposé pour le dashboard.
  const globalRevenue = 0;

  return {
    companies,
    activeCompanies: active,
    employes,
    users,
    holdings,
    subsidiaries,
    gieUsers,
    globalRevenue,
    pendingApplications: await countPendingApplications(),
  };
}

async function validateCreatePayload(payload, companyType) {
  const name = String(payload.name || "").trim();
  const adminEmail = String(payload.adminEmail || "").trim().toLowerCase();

  if (!name) {
    const err = new Error("Le nom de l'entreprise est requis");
    err.status = 400;
    throw err;
  }
  if (!adminEmail) {
    const err = new Error("L'email de l'administrateur est requis");
    err.status = 400;
    throw err;
  }

  if (companyType === SUBSIDIARY) {
    const parentId = Number(payload.parentId);
    if (!parentId || Number.isNaN(parentId)) {
      const err = new Error("Une filiale doit être rattachée à un siège (holding)");
      err.status = 400;
      throw err;
    }
    const parent = await one(
      "SELECT id, company_type, status FROM companies WHERE id = ?",
      [parentId],
    );
    if (!parent) {
      const err = new Error("Siège (holding) introuvable");
      err.status = 404;
      throw err;
    }
    if (parent.company_type !== HOLDING) {
      const err = new Error(
        "Le siège parent doit être une entreprise de type groupe (holding)",
      );
      err.status = 400;
      throw err;
    }
    if (parent.status !== "active") {
      const err = new Error("Le siège parent est suspendu");
      err.status = 403;
      throw err;
    }
  }

  if (companyType === HOLDING && payload.parentId) {
    const err = new Error("Un siège (holding) ne peut pas avoir de parent");
    err.status = 400;
    throw err;
  }

  return { name, adminEmail };
}

async function createAdminUser(db, { adminEmail, adminFullName, companyId }) {
  const existingEmail = await db.one("SELECT id FROM users WHERE lower(email) = ?", [
    adminEmail,
  ]);
  if (existingEmail) {
    const err = new Error("Un compte existe déjà avec cet email");
    err.status = 409;
    throw err;
  }

  const temporaryPassword = generateTemporaryPassword();
  // Synchrone : la version async céderait la main pendant la transaction SQLite.
  const passwordHash = bcrypt.hashSync(temporaryPassword, 10);
  const usernameBase =
    adminEmail
      .split("@")[0]
      .replace(/[^a-z0-9._-]/gi, "")
      .toLowerCase() || "admin";

  let username = usernameBase;
  let suffix = 1;
  while (await db.one("SELECT id FROM users WHERE username = ?", [username])) {
    username = `${usernameBase}${suffix}`;
    suffix += 1;
  }

  await db.run(
    `
    INSERT INTO users (username, email, password_hash, role, company_id, full_name, must_change_password)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `,
    [username, adminEmail, passwordHash, COMPANY_ADMIN, companyId, adminFullName],
  );

  return { email: adminEmail, username, temporaryPassword, fullName: adminFullName };
}

export async function createCompany(payload, audit = {}) {
  const companyType = resolveCompanyType(payload);
  const adminFullName =
    String(payload.adminFullName || "").trim() || "Administrateur";
  const { name, adminEmail } = await validateCreatePayload(payload, companyType);

  const modules =
    Array.isArray(payload.modules) && payload.modules.length
      ? payload.modules
      : DEFAULT_COMPANY_MODULES;

  const matriculePrefix = suggestMatriculePrefix(name);
  const country = String(payload.country || "").trim() || null;
  const parentId =
    companyType === SUBSIDIARY ? Number(payload.parentId) : null;

  const result = await tx(async (db) => {
    const slug = await uniqueSlug(db, slugify(payload.slug || name));
    const { id: companyId } = await db.run(
      `INSERT INTO companies (name, slug, status, company_type, parent_id, country)
       VALUES (?, ?, 'active', ?, ?, ?)`,
      [name, slug, companyType, parentId, country],
    );

    const settingsCountry = String(payload.country || country || "").trim();
    const settingsCity = String(payload.city || "").trim();
    const settingsAddress = String(payload.address || "").trim();
    const settingsPhone = String(payload.phone || payload.companyPhone || "").trim();

    await db.run(
      `
      INSERT INTO company_settings (
        company_id, company_name, country, city, address, phone,
        matricule_prefix, matricule_next_seq
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `,
      [
        companyId,
        name,
        settingsCountry,
        settingsCity,
        settingsAddress,
        settingsPhone,
        matriculePrefix,
      ],
    );

    for (const key of DEFAULT_COMPANY_MODULES) {
      await db.run(
        `INSERT INTO company_modules (company_id, module_key, enabled) VALUES (?, ?, ?)`,
        [companyId, key, modules.includes(key) ? 1 : 0],
      );
    }

    const adminAccount = await createAdminUser(db, {
      adminEmail,
      adminFullName,
      companyId,
    });

    await ensureCompanySettings(db, companyId);

    return {
      company: await getCompanyById(companyId, db),
      adminAccount: {
        ...adminAccount,
        role: COMPANY_ADMIN,
      },
    };
  });

  await logActivity({
    type: "company_created",
    label: "Entreprise créée",
    detail: result.company?.name || name,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  if (result.adminAccount) {
    await logActivity({
      type: "account_created",
      label: "Compte créé",
      detail: `${result.adminAccount.fullName} (${result.adminAccount.role}) — ${result.company?.name || name}`,
      actorId: audit.actorId,
      actorName: audit.actorName,
      ipAddress: audit.ipAddress,
    });
  }

  return result;
}

async function assertCompanyExists(id) {
  const existing = await one(
    "SELECT id FROM companies WHERE id = ? AND deleted_at IS NULL",
    [id],
  );
  if (!existing) {
    const err = new Error("Entreprise introuvable");
    err.status = 404;
    throw err;
  }
}

export async function updateCompanyStatus(companyId, status) {
  const allowed = ["active", "suspended"];
  if (!allowed.includes(status)) {
    const err = new Error("Statut invalide");
    err.status = 400;
    throw err;
  }

  await assertCompanyExists(Number(companyId));

  await run(
    `UPDATE companies SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [status, Number(companyId)],
  );

  return getCompanyById(companyId);
}

export async function deleteCompany(companyId) {
  const id = Number(companyId);
  await assertCompanyExists(id);

  await run(
    `UPDATE companies
     SET deleted_at = CURRENT_TIMESTAMP, status = 'suspended', updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [id],
  );

  return { id: String(id), deleted: true };
}

export async function updateCompanyModules(companyId, modules) {
  const id = Number(companyId);
  await assertCompanyExists(id);

  const enabledSet = new Set(
    Array.isArray(modules) ? modules.filter(Boolean) : [],
  );

  await tx(async (db) => {
    for (const key of DEFAULT_COMPANY_MODULES) {
      await db.run(
        `INSERT INTO company_modules (company_id, module_key, enabled)
         VALUES (?, ?, ?)
         ON CONFLICT(company_id, module_key) DO UPDATE SET enabled = excluded.enabled`,
        [id, key, enabledSet.has(key) ? 1 : 0],
      );
    }
  });

  return getCompanyById(id);
}

export async function assertCompanyActive(companyId) {
  const row = await one("SELECT status, deleted_at FROM companies WHERE id = ?", [
    Number(companyId),
  ]);
  if (!row || row.deleted_at) {
    const err = new Error("Entreprise introuvable");
    err.status = 404;
    throw err;
  }
  if (row.status !== "active") {
    const err = new Error("L'accès à cette entreprise est suspendu");
    err.status = 403;
    throw err;
  }
}

export async function isModuleEnabled(companyId, moduleKey) {
  const row = await one(
    `SELECT enabled FROM company_modules WHERE company_id = ? AND module_key = ?`,
    [Number(companyId), moduleKey],
  );
  return row ? Boolean(row.enabled) : false;
}

export async function getEnabledModuleKeys(companyId) {
  const rows = await many(
    `SELECT module_key, enabled FROM company_modules WHERE company_id = ? ORDER BY module_key`,
    [Number(companyId)],
  );

  if (!rows.length) {
    return [...DEFAULT_COMPANY_MODULES];
  }

  return rows.filter((row) => row.enabled).map((row) => row.module_key);
}
