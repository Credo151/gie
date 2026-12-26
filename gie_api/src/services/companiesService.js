import bcrypt from "bcryptjs";
import { many, one, run, tx } from "../db/client.js";
import {
  DEFAULT_COMPANY_MODULES,
  COMPANY_ADMIN,
  COMPANY_ADMIN_ROLES,
  COMPANY_STAFF_ROLES,
  PLATFORM_STAFF_ROLES,
  QUITUS_DEPENDENT_MODULES,
  QUITUS_INCLUDED_MODULES,
  sanitizeModulesForOffer,
} from "../constants/roles.js";
import {
  STANDALONE,
  HOLDING,
  MOTHER,
  SUBSIDIARY,
  COMPANY_TYPES,
} from "../constants/companyTypes.js";
import { isImpersonationSession } from "../utils/impersonation.js";
import { suggestMatriculePrefix } from "../utils/matricule.js";
import { generateTemporaryPassword } from "../utils/password.js";
import {
  ensureCompanySettings,
  getCompanySettings,
  syncCompanySettingsName,
} from "./companySettingsService.js";
import { countPendingApplications } from "./applicationsService.js";
import { synchroniserIdentiteQuitus } from "./quitusClient.js";
import { logActivity } from "./activityService.js";
import { getPlatformSettings } from "./adminPlatformService.js";
import { getQuitusGieStatus } from "./quitusClient.js";
import {
  countPlatformEmployees,
  employeesCountSql,
  recordHeadcount,
  resolveBillingRootId,
} from "./headcountService.js";
import {
  sendApplicationReceivedApplicantEmail,
  sendCompanyAdminCredentialsEmail,
  sendStaffCredentialsEmail,
  scheduleDelayedTask,
} from "./mailService.js";
import { config } from "../config.js";

function mailOutcome(mail) {
  return {
    emailSent: Boolean(mail?.sent),
    emailSimulated: Boolean(mail?.simulated),
    emailError: mail?.error || null,
  };
}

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

function parseQuitusLinkJson(raw) {
  if (!raw) return null;
  if (typeof raw === "object") return raw;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function mapCompanyRow(row, modules = [], extras = {}) {
  if (!row) return null;
  const withQuitus = Boolean(row.with_quitus);
  const quitusLink = parseQuitusLinkJson(row.quitus_link_json);
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    status: row.status,
    companyType: row.company_type || STANDALONE,
    parentId: row.parent_id ?? null,
    country: row.country ?? null,
    withQuitus,
    quitusSocieteId: row.quitus_societe_id || null,
    quitusLink,
    quitusArchivedAt: row.quitus_archived_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    modules,
    employesCount: Number(row.employesCount ?? 0),
    billableEmployesCount: Number(row.billableEmployesCount ?? 0),
    employeeQuota: row.employee_quota ?? null,
    usersCount: row.usersCount ?? 0,
    ...extras,
  };
}

async function getCompanyModules(db, companyId) {
  const rows = await db.many(
    `SELECT module_key AS "moduleKey", enabled, source, granted_at AS "grantedAt"
     FROM company_modules WHERE company_id = ? ORDER BY module_key`,
    [companyId],
  );

  const byKey = Object.fromEntries(rows.map((r) => [r.moduleKey, r]));

  return DEFAULT_COMPANY_MODULES.map((moduleKey) => {
    const row = byKey[moduleKey];
    const enabled = Boolean(row?.enabled);
    return {
      moduleKey,
      enabled,
      source: enabled ? row?.source || null : null,
      grantedAt: enabled ? row?.grantedAt || null : null,
    };
  });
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

const COMPANY_COUNTERS_SQL = `
      ${employeesCountSql("c.id")} AS "employesCount",
      ${employeesCountSql("c.id", { billable: true })} AS "billableEmployesCount",
      (SELECT COUNT(*) FROM users u WHERE u.company_id = c.id) AS "usersCount"`;

function listChildren(db, parentId, companyType) {
  return db.many(
    `
    SELECT c.*,${COMPANY_COUNTERS_SQL}
    FROM companies c
    WHERE c.parent_id = ? AND c.company_type = ?
      AND c.deleted_at IS NULL
    ORDER BY c.name ASC
  `,
    [Number(parentId), companyType],
  );
}

/**
 * Périmètre d'un siège ou d'une mère :
 * mères directes, filiales directes, et filiales des mères.
 */
export async function countGroupStructure(rootId) {
  const id = Number(rootId);
  const mothers = await one(
    `SELECT COUNT(*) AS n FROM companies
     WHERE parent_id = ? AND company_type = ? AND deleted_at IS NULL`,
    [id, MOTHER],
  );
  const subsidiaries = await one(
    `SELECT COUNT(*) AS n FROM companies c
     WHERE c.deleted_at IS NULL AND c.company_type = ?
       AND (
         c.parent_id = ?
         OR c.parent_id IN (
           SELECT id FROM companies
           WHERE parent_id = ? AND company_type = ? AND deleted_at IS NULL
         )
       )`,
    [SUBSIDIARY, id, id, MOTHER],
  );
  return {
    mothersCount: Number(mothers?.n ?? 0),
    subsidiariesCount: Number(subsidiaries?.n ?? 0),
  };
}

export function getCompanyRecord(companyId) {
  return one("SELECT * FROM companies WHERE id = ?", [Number(companyId)]);
}

export async function isHoldingCompany(companyId) {
  const row = await getCompanyRecord(companyId);
  return row?.company_type === HOLDING;
}

export async function isMotherCompany(companyId) {
  const row = await getCompanyRecord(companyId);
  return row?.company_type === MOTHER;
}

/** Siège ou entreprise mère : peut opérer la vue groupe / créer des filiales. */
export async function isGroupOperatorCompany(companyId) {
  const row = await getCompanyRecord(companyId);
  return row?.company_type === HOLDING || row?.company_type === MOTHER;
}

/**
 * Filiale (ou mère) appartenant au périmètre d'un siège / d'une mère.
 * - mère : enfant direct du siège
 * - filiale : enfant du siège OU d'une mère elle-même enfant du siège
 */
export async function isSubsidiaryOf(holdingId, subsidiaryId) {
  const targetId = Number(subsidiaryId);
  const rootId = Number(holdingId);
  const row = await one(
    `SELECT id, parent_id, company_type FROM companies
     WHERE id = ? AND deleted_at IS NULL`,
    [targetId],
  );
  if (!row) return false;
  if (Number(row.parent_id) === rootId) return true;

  if (row.company_type === SUBSIDIARY && row.parent_id) {
    const parent = await one(
      `SELECT id, parent_id, company_type FROM companies
       WHERE id = ? AND deleted_at IS NULL`,
      [Number(row.parent_id)],
    );
    if (
      parent?.company_type === MOTHER &&
      Number(parent.parent_id) === rootId
    ) {
      return true;
    }
  }
  return false;
}

export async function countSubsidiaries(holdingId) {
  const { subsidiariesCount } = await countGroupStructure(holdingId);
  return subsidiariesCount;
}

/** Vue groupe : siège (holding) ou entreprise mère. */
export async function hasGroupView(companyId) {
  const record = await getCompanyRecord(companyId);
  return (
    record?.company_type === HOLDING || record?.company_type === MOTHER
  );
}

export async function listCompanies(filters = {}) {
  const { parentId, companyType, topLevel } = filters;

  let sql = `
    SELECT c.*,${COMPANY_COUNTERS_SQL}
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
  // Liste principale : autonomes et sièges ; mères / filiales restent dans la vue groupe.
  if (topLevel) {
    sql += " AND COALESCE(c.company_type, '') NOT IN (?, ?)";
    params.push(SUBSIDIARY, MOTHER);
  }

  sql += " ORDER BY c.created_at DESC, c.id DESC";

  const rows = await many(sql, params);

  const companies = [];
  for (const row of rows) {
    const parent = await getParentInfo(sharedClient, row.parent_id);
    const structure =
      row.company_type === HOLDING || row.company_type === MOTHER
        ? await countGroupStructure(row.id)
        : { mothersCount: 0, subsidiariesCount: 0 };

    companies.push(
      mapCompanyRow(row, await getCompanyModules(sharedClient, row.id), {
        parent,
        mothersCount: structure.mothersCount,
        subsidiariesCount: structure.subsidiariesCount,
      }),
    );
  }
  return companies;
}

export async function getCompanyById(id, db = sharedClient) {
  const row = await db.one(
    `
    SELECT c.*,${COMPANY_COUNTERS_SQL}
    FROM companies c WHERE c.id = ? AND c.deleted_at IS NULL
  `,
    [Number(id)],
  );

  if (!row) return null;

  const settings = await getCompanySettings(row.id, db);
  const adminUser = await db.one(
    `SELECT id, username, email, full_name AS "fullName", role, created_at AS "createdAt",
            COALESCE(must_change_password, 0) AS "mustChangePassword"
     FROM users WHERE company_id = ? AND role IN ('company_admin', 'admin')
     ORDER BY id ASC LIMIT 1`,
    [row.id],
  );

  const parent = await getParentInfo(db, row.parent_id);
  const { mothers, subsidiaries } = await loadGroupTree(db, row);

  return {
    ...mapCompanyRow(row, await getCompanyModules(db, row.id), {
      parent,
      mothers,
      subsidiaries,
      mothersCount: mothers.length,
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
          mustChangePassword: Boolean(Number(adminUser.mustChangePassword)),
        }
      : null,
  };
}

async function countRows(sql, params = []) {
  return (await one(sql, params)).n;
}

async function mapChildCompany(db, childRow, extras = {}) {
  return mapCompanyRow(childRow, await getCompanyModules(db, childRow.id), extras);
}

/** Mères du siège, avec leurs filiales, plus les filiales rattachées directement. */
async function loadGroupTree(db, row) {
  if (row.company_type !== HOLDING && row.company_type !== MOTHER) {
    return { mothers: [], subsidiaries: [] };
  }

  if (row.company_type === MOTHER) {
    const kidRows = await listChildren(db, row.id, SUBSIDIARY);
    const subsidiaries = [];
    for (const kid of kidRows) {
      subsidiaries.push(await mapChildCompany(db, kid));
    }
    return { mothers: [], subsidiaries };
  }

  const motherRows = await listChildren(db, row.id, MOTHER);
  const mothers = [];
  const subsidiaries = [];

  for (const motherRow of motherRows) {
    const kidRows = await listChildren(db, motherRow.id, SUBSIDIARY);
    const kids = [];
    for (const kid of kidRows) {
      const mapped = await mapChildCompany(db, kid, {
        motherId: motherRow.id,
        motherName: motherRow.name,
      });
      kids.push(mapped);
      subsidiaries.push(mapped);
    }
    mothers.push(
      await mapChildCompany(db, motherRow, {
        subsidiaries: kids,
        subsidiariesCount: kids.length,
      }),
    );
  }

  for (const kid of await listChildren(db, row.id, SUBSIDIARY)) {
    subsidiaries.push(
      await mapChildCompany(db, kid, { motherId: null, motherName: "" }),
    );
  }

  return { mothers, subsidiaries };
}

export async function getPlatformStats() {
  // Entreprises inscrites = sièges et autonomes. Mères et filiales appartiennent au groupe.
  const topLevel = "deleted_at IS NULL AND COALESCE(company_type, '') NOT IN (?, ?)";
  const companies = await countRows(
    `SELECT COUNT(*) AS n FROM companies WHERE ${topLevel}`,
    [SUBSIDIARY, MOTHER],
  );
  const employes = await countPlatformEmployees();
  const users = await countRows(
    "SELECT COUNT(*) AS n FROM users WHERE role != 'super_admin'",
  );
  const active = await countRows(
    `SELECT COUNT(*) AS n FROM companies WHERE status = 'active' AND ${topLevel}`,
    [SUBSIDIARY, MOTHER],
  );
  const holdings = await countRows(
    "SELECT COUNT(*) AS n FROM companies WHERE company_type = 'holding' AND deleted_at IS NULL",
  );
  const mothers = await countRows(
    "SELECT COUNT(*) AS n FROM companies WHERE company_type = ? AND deleted_at IS NULL",
    [MOTHER],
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
    mothers,
    subsidiaries,
    gieUsers,
    globalRevenue,
    pendingApplications: await countPendingApplications(),
    pendingModuleRequests: await countRows(
      "SELECT COUNT(*) AS n FROM company_module_requests WHERE status = 'pending'",
    ),
    quitusModuleMerges: await listRecentQuitusModuleMerges(),
  };
}

/** Ajouts de modules arrivés via Quitus sur les 30 derniers jours, regroupés par entreprise et par envoi. */
async function listRecentQuitusModuleMerges() {
  const depuis = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const rows = await many(
    `SELECT cm.company_id AS "companyId", c.name, cm.module_key AS "moduleKey", cm.granted_at AS "grantedAt"
     FROM company_modules cm
     JOIN companies c ON c.id = cm.company_id
     WHERE cm.source = 'quitus' AND cm.enabled = 1 AND c.deleted_at IS NULL AND cm.granted_at >= ?
     ORDER BY cm.granted_at DESC
     LIMIT 50`,
    [depuis],
  );
  const groupes = new Map();
  for (const row of rows) {
    const cle = `${row.companyId}-${row.grantedAt}`;
    if (!groupes.has(cle)) {
      groupes.set(cle, {
        companyId: row.companyId,
        companyName: row.name,
        grantedAt: row.grantedAt,
        modules: [],
      });
    }
    groupes.get(cle).modules.push(row.moduleKey);
  }
  return [...groupes.values()].slice(0, 10);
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

  if (companyType === MOTHER) {
    const parentId = Number(payload.parentId);
    if (!parentId || Number.isNaN(parentId)) {
      const err = new Error(
        "Une entreprise mère doit être rattachée au siège du groupe",
      );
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
        "Le parent d'une entreprise mère doit être le siège du groupe",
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

  if (companyType === SUBSIDIARY) {
    const parentId = Number(payload.parentId);
    if (!parentId || Number.isNaN(parentId)) {
      const err = new Error(
        "Une filiale doit être rattachée à une entreprise mère ou au siège",
      );
      err.status = 400;
      throw err;
    }
    const parent = await one(
      "SELECT id, company_type, status FROM companies WHERE id = ?",
      [parentId],
    );
    if (!parent) {
      const err = new Error("Entreprise parente introuvable");
      err.status = 404;
      throw err;
    }
    if (parent.company_type !== HOLDING && parent.company_type !== MOTHER) {
      const err = new Error(
        "Le parent d'une filiale doit être une entreprise mère ou le siège",
      );
      err.status = 400;
      throw err;
    }
    if (parent.status !== "active") {
      const err = new Error("L'entreprise parente est suspendue");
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
  const temporaryPassword = generateTemporaryPassword();
  // Synchrone : la version async céderait la main pendant la transaction SQLite.
  const passwordHash = bcrypt.hashSync(temporaryPassword, 10);

  const existing = await db.one(
    `SELECT id, username, company_id, status, role,
            COALESCE(token_version, 0) AS token_version
     FROM users WHERE lower(email) = ?`,
    [adminEmail],
  );

  if (existing) {
    let linkedCompany = null;
    if (existing.company_id) {
      linkedCompany = await db.one(
        `SELECT id, deleted_at FROM companies WHERE id = ?`,
        [existing.company_id],
      );
    }
    // L'équipe GIE n'a pas d'entreprise : sans ce garde-fou, son compte passerait pour orphelin
    // et serait converti en admin d'entreprise. Jamais réutilisable, même désactivé.
    const isPlatformStaff = PLATFORM_STAFF_ROLES.includes(existing.role);
    const orphanOrDisabled =
      existing.status === "disabled" ||
      !existing.company_id ||
      !linkedCompany ||
      linkedCompany.deleted_at;

    if (isPlatformStaff || !orphanOrDisabled) {
      const err = new Error("Un compte existe déjà avec cet email");
      err.status = 409;
      throw err;
    }

    // Réactive un compte orphelin / désactivé (retests Quitus→GIE, soft-delete).
    await db.run(
      `UPDATE users SET
         password_hash = ?,
         role = ?,
         company_id = ?,
         full_name = COALESCE(NULLIF(?, ''), full_name),
         status = 'active',
         must_change_password = 1,
         token_version = COALESCE(token_version, 0) + 1,
         password_changed_at = NULL,
         updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        passwordHash,
        COMPANY_ADMIN,
        companyId,
        adminFullName || "",
        existing.id,
      ],
    );

    return {
      id: existing.id,
      email: adminEmail,
      username: existing.username,
      temporaryPassword,
      fullName: adminFullName,
      tokenVersion: Number(existing.token_version || 0) + 1,
      reused: true,
    };
  }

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

  const inserted = await db.run(
    `
    INSERT INTO users (username, email, password_hash, role, company_id, full_name, must_change_password)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `,
    [username, adminEmail, passwordHash, COMPANY_ADMIN, companyId, adminFullName],
  );

  return {
    id: inserted.id,
    email: adminEmail,
    username,
    temporaryPassword,
    fullName: adminFullName,
    tokenVersion: 0,
  };
}

/**
 * @param {object} payload
 * @param {object} [audit]
 * @param {{ sendCredentialsEmail?: boolean }} [options]
 *   `sendCredentialsEmail: false` quand l'appelant envoie déjà un e-mail
 *   plus riche (ex. approbation d'inscription).
 */
export async function createCompany(payload, audit = {}, options = {}) {
  const companyType = resolveCompanyType(payload);
  const adminFullName =
    String(payload.adminFullName || "").trim() || "Administrateur";
  const { name, adminEmail } = await validateCreatePayload(payload, companyType);

  const withQuitus = Boolean(payload.withQuitus);
  let sourceModules = Array.isArray(payload.modules) ? payload.modules : [];
  if (!sourceModules.length) {
    try {
      const platform = await getPlatformSettings();
      sourceModules = Array.isArray(platform.defaultModules)
        ? platform.defaultModules
        : [];
    } catch {
      sourceModules = [];
    }
  }
  if (!sourceModules.length) {
    sourceModules = withQuitus
      ? DEFAULT_COMPANY_MODULES
      : DEFAULT_COMPANY_MODULES.filter(
          (key) => !QUITUS_DEPENDENT_MODULES.includes(key),
        );
  }
  const modules = sanitizeModulesForOffer(sourceModules, withQuitus);

  const matriculePrefix = suggestMatriculePrefix(name);
  const country = String(payload.country || "").trim() || null;
  const parentId =
    companyType === SUBSIDIARY || companyType === MOTHER
      ? Number(payload.parentId)
      : null;
  // Contact entreprise : e-mail saisi, sinon e-mail admin (jamais vide à la création).
  const settingsEmail = String(
    payload.email || payload.companyEmail || adminEmail || "",
  )
    .trim()
    .toLowerCase();
  if (!settingsEmail) {
    const err = new Error(
      "L'e-mail de l'entreprise (ou de l'administrateur) est requis",
    );
    err.status = 400;
    throw err;
  }

  const result = await tx(async (db) => {
    const slug = await uniqueSlug(db, slugify(payload.slug || name));
    const { id: companyId } = await db.run(
      `INSERT INTO companies (name, slug, status, company_type, parent_id, country, with_quitus)
       VALUES (?, ?, 'active', ?, ?, ?, ?)`,
      [name, slug, companyType, parentId, country, withQuitus ? 1 : 0],
    );

    const settingsCountry = String(payload.country || country || "").trim();
    const settingsCity = String(payload.city || "").trim();
    const settingsAddress = String(payload.address || "").trim();
    const companyPhone = String(payload.companyPhone || "").trim();
    const settingsPhone = String(
      payload.phone || payload.contactPhone || companyPhone || "",
    ).trim();
    const documentsJson =
      payload.documents && typeof payload.documents === "object"
        ? JSON.stringify(payload.documents)
        : null;

    await db.run(
      `
      INSERT INTO company_settings (
        company_id, company_name, country, city, address, phone, email,
        company_phone, website, employee_count, tax_id, contact_role, message,
        matricule_prefix, matricule_next_seq, documents_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `,
      [
        companyId,
        name,
        settingsCountry,
        settingsCity,
        settingsAddress,
        settingsPhone,
        settingsEmail,
        companyPhone,
        String(payload.website || "").trim(),
        String(payload.employeeCount || "").trim(),
        String(payload.taxId || "").trim(),
        String(payload.contactRole || "").trim(),
        String(payload.message || "").trim(),
        matriculePrefix,
        documentsJson,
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

  if (result.adminAccount && options.sendCredentialsEmail !== false) {
    const companyName = result.company?.name || name;
    const credentialsPayload = {
      to: result.adminAccount.email,
      fullName: result.adminAccount.fullName,
      username: result.adminAccount.username,
      temporaryPassword: result.adminAccount.temporaryPassword,
      companyName,
      companyType,
      userId: result.adminAccount.id,
      tokenVersion: result.adminAccount.tokenVersion ?? 0,
    };

    // 1) Accusé de réception / étude du dossier (immédiat).
    const ack = await sendApplicationReceivedApplicantEmail({
      to: result.adminAccount.email,
      contactName: result.adminAccount.fullName,
      companyName,
      source: "registration",
    });

    // 2) Accès ~1 min plus tard (ne bloque pas la réponse SA).
    const delayMs = config.mail.credentialsDelayMs;
    scheduleDelayedTask(async () => {
      const mail = await sendCompanyAdminCredentialsEmail(credentialsPayload);
      console.log(
        `[mail] accès admin après accusé (${delayMs}ms) → ${credentialsPayload.to}`,
        mail.sent ? "envoyé" : mail.simulated ? "simulé" : mail.error || "échec",
      );
      return mail;
    }, delayMs);

    result.adminAccount = {
      ...result.adminAccount,
      // Mot de passe encore utile à l'écran SA (l'e-mail d'accès part plus tard).
      acknowledgmentEmailSent: Boolean(ack?.sent || ack?.simulated),
      credentialsEmailScheduled: true,
      credentialsEmailDelayMs: delayMs,
      ...mailOutcome(ack),
    };
  }

  return result;
}

/**
 * Renvoie l'e-mail d'accès d'un compte entreprise (admin par défaut) qui n'a
 * pas encore défini son mot de passe. Nouveau mot de passe temporaire et
 * nouvelle version de jeton : les anciens liens deviennent invalides.
 * @param {number|string} companyId
 * @param {{ userId?: number|string }} [payload]
 * @param {object} [audit]
 */
export async function resendCompanyCredentials(companyId, payload = {}, audit = {}) {
  const company = await getCompanyRecord(companyId);
  if (!company || company.deleted_at) {
    const err = new Error("Entreprise introuvable");
    err.status = 404;
    throw err;
  }

  const roles = payload.userId ? COMPANY_STAFF_ROLES : COMPANY_ADMIN_ROLES;
  const placeholders = roles.map(() => "?").join(", ");
  const user = await one(
    `SELECT u.id, u.username, u.email, u.full_name, u.role,
            COALESCE(u.status, 'active') AS status,
            COALESCE(u.must_change_password, 0) AS must_change_password,
            r.name AS role_name
     FROM users u
     LEFT JOIN company_roles r ON r.id = u.company_role_id
     WHERE u.company_id = ? AND u.role IN (${placeholders})
       ${payload.userId ? "AND u.id = ?" : ""}
     ORDER BY u.id ASC LIMIT 1`,
    [company.id, ...roles, ...(payload.userId ? [Number(payload.userId)] : [])],
  );

  if (!user) {
    const err = new Error(
      payload.userId
        ? "Compte introuvable pour cette entreprise"
        : "Aucun compte administrateur pour cette entreprise",
    );
    err.status = 404;
    throw err;
  }
  if (user.status === "disabled") {
    const err = new Error("Ce compte est désactivé");
    err.status = 409;
    throw err;
  }
  if (!Number(user.must_change_password)) {
    const err = new Error(
      "Ce compte a déjà défini son mot de passe : l'utilisateur peut se connecter normalement.",
    );
    err.status = 409;
    throw err;
  }
  if (!user.email) {
    const err = new Error("Ce compte n'a pas d'adresse e-mail");
    err.status = 400;
    throw err;
  }

  const temporaryPassword = generateTemporaryPassword();
  await run(
    `UPDATE users SET password_hash = ?, must_change_password = 1,
       token_version = COALESCE(token_version, 0) + 1, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [bcrypt.hashSync(temporaryPassword, 10), user.id],
  );
  const { token_version: tokenVersion } = await one(
    "SELECT COALESCE(token_version, 0) AS token_version FROM users WHERE id = ?",
    [user.id],
  );

  const isAdmin = COMPANY_ADMIN_ROLES.includes(user.role);
  const mailPayload = {
    to: user.email,
    fullName: user.full_name,
    username: user.username,
    temporaryPassword,
    companyName: company.name,
    userId: user.id,
    tokenVersion: Number(tokenVersion || 0),
  };
  const mail = isAdmin
    ? await sendCompanyAdminCredentialsEmail({
        ...mailPayload,
        companyType: company.company_type,
      })
    : await sendStaffCredentialsEmail({
        ...mailPayload,
        roleName: user.role_name || (user.role === "rh_manager" ? "Gestionnaire RH" : null),
      });

  await logActivity({
    type: "credentials_resent",
    label: "E-mail d'accès renvoyé",
    detail: `${user.full_name || user.email} — ${company.name}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  return {
    userId: String(user.id),
    email: user.email,
    fullName: user.full_name,
    // Transmis au super-admin uniquement si l'e-mail n'est pas parti.
    ...(mail.sent ? {} : { temporaryPassword }),
    ...mailOutcome(mail),
  };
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

/** Renommage réservé au super-admin (companies + company_settings). */
export async function updateCompanyName(companyId, name, audit = {}) {
  const id = Number(companyId);
  const nextName = String(name || "").trim().slice(0, 160);
  if (!nextName) {
    const err = new Error("Le nom de l'entreprise est requis");
    err.status = 400;
    throw err;
  }

  await assertCompanyExists(id);
  const previous = await one(
    "SELECT name, quitus_societe_id FROM companies WHERE id = ?",
    [id],
  );

  await tx(async (db) => {
    await db.run(
      `UPDATE companies SET name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [nextName, id],
    );
    await syncCompanySettingsName(db, id, nextName);
  });

  await logActivity({
    type: "company_renamed",
    label: "Entreprise renommée",
    detail: `${previous?.name || `#${id}`} → ${nextName}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  if (previous?.quitus_societe_id) {
    try {
      await synchroniserIdentiteQuitus({
        gieCompanyId: String(id),
        companyName: nextName,
      });
    } catch (err) {
      console.warn(
        `[quitus] sync identité (nom) ignorée pour entreprise #${id} :`,
        err?.message || err,
      );
    }
  }

  return getCompanyById(id);
}

const DELETION_SNAPSHOT_COLUMNS =
  "id, name, company_type, parent_id, quitus_societe_id";

/** Entités rattachées à tous les niveaux (mères → filiales…), non supprimées. */
async function listActiveDescendants(companyId) {
  const descendants = [];
  const vus = new Set([Number(companyId)]);
  let frontier = [Number(companyId)];
  while (frontier.length) {
    const rows = await many(
      `SELECT ${DELETION_SNAPSHOT_COLUMNS} FROM companies
       WHERE parent_id IN (${frontier.map(() => "?").join(", ")}) AND deleted_at IS NULL`,
      frontier,
    );
    frontier = [];
    for (const row of rows) {
      const childId = Number(row.id);
      if (vus.has(childId)) continue;
      vus.add(childId);
      descendants.push(row);
      frontier.push(childId);
    }
  }
  return descendants;
}

/** Nombre d'entités supprimées avec celle-ci (cascade). */
export async function countCompanyDescendants(companyId) {
  return (await listActiveDescendants(companyId)).length;
}

/**
 * Suppression GIE uniquement (soft-delete) : l'entité et toutes ses entités rattachées.
 * Les sociétés Quitus ne sont pas supprimées ; Quitus et les admins sont notifiés.
 */
export async function deleteCompany(companyId) {
  const id = Number(companyId);
  await assertCompanyExists(id);
  const billingRootId = await resolveBillingRootId(id);

  const entite = await one(
    `SELECT ${DELETION_SNAPSHOT_COLUMNS} FROM companies WHERE id = ?`,
    [id],
  );
  const descendants = await listActiveDescendants(id);
  const ids = [id, ...descendants.map((row) => Number(row.id))];
  const placeholders = ids.map(() => "?").join(", ");

  let siegeId = null;
  try {
    const { trouverSiege } = await import("./quitusLifecycleService.js");
    siegeId = await trouverSiege(id);
  } catch {
    siegeId = null;
  }

  await run(
    `UPDATE companies
     SET deleted_at = CURRENT_TIMESTAMP, status = 'suspended', updated_at = CURRENT_TIMESTAMP
     WHERE id IN (${placeholders}) AND deleted_at IS NULL`,
    ids,
  );

  // Coupe les sessions déjà ouvertes (JWT) des comptes de ces entreprises.
  await run(
    `UPDATE users
     SET token_version = COALESCE(token_version, 0) + 1, updated_at = CURRENT_TIMESTAMP
     WHERE company_id IN (${placeholders})`,
    ids,
  );

  if (!ids.includes(billingRootId)) {
    await recordHeadcount(billingRootId);
  }

  let quitus = { etat: "non_concerne" };
  try {
    const { apresSuppressionGie } = await import("./quitusLifecycleService.js");
    ({ quitus } = await apresSuppressionGie(
      entite,
      descendants,
      siegeId && !ids.includes(siegeId) ? siegeId : null,
    ));
  } catch (err) {
    quitus = { etat: "erreur", message: err.message };
  }

  return {
    id: String(id),
    deleted: true,
    deletedIds: ids.map(String),
    quitusNotification: quitus,
  };
}

/**
 * Sociétés supprimées côté Quitus : rien n'est supprimé dans GIE.
 * Chaque entité reliée perd l'offre Quitus (et les modules qui en dépendent, ex. Finances),
 * est marquée `quitus_archived_at` pour ne plus être renvoyée automatiquement à Quitus,
 * et ses administrateurs, ceux du siège et les super-admins sont notifiés.
 * @param {string[]} quitusSocieteIds
 * @param {{ reason?: string, actorName?: string, ipAddress?: string }} [audit]
 */
export async function archiveCompaniesByQuitusIds(quitusSocieteIds = [], audit = {}) {
  const ids = [...new Set(
    (Array.isArray(quitusSocieteIds) ? quitusSocieteIds : [])
      .map((id) => String(id || "").trim())
      .filter(Boolean),
  )];
  if (ids.length === 0) {
    return { archived: [], skipped: [] };
  }

  const archived = [];
  const skipped = [];

  for (const quitusId of ids) {
    const row = await one(
      `SELECT id, name, deleted_at FROM companies
       WHERE quitus_societe_id = ? AND deleted_at IS NULL
       ORDER BY id DESC LIMIT 1`,
      [quitusId],
    );
    if (!row) {
      skipped.push({ quitusSocieteId: quitusId, reason: "not_found" });
      continue;
    }
    await updateCompanyQuitusOffer(row.id, false, audit, {
      propagateToSubsidiaries: false,
    });
    await run(
      `UPDATE companies SET quitus_archived_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [row.id],
    );
    archived.push({
      companyId: row.id,
      name: row.name,
      quitusSocieteId: quitusId,
    });
    await logActivity({
      type: "company_quitus_removed_from_quitus",
      label: "Société Quitus supprimée côté Quitus",
      detail: `${row.name} : offre Quitus retirée (${audit.reason || "archived_on_quitus"})`,
      actorName: audit.actorName || "Quitus",
      ipAddress: audit.ipAddress,
    });
    try {
      const { purgerFileQuitus } = await import("./quitusTiersSync.js");
      await purgerFileQuitus([row.id]);
      const { apresSuppressionQuitus } = await import("./quitusLifecycleService.js");
      await apresSuppressionQuitus(row, quitusId);
    } catch {
      /* la notification ne bloque pas le retrait de l'offre */
    }
  }

  return { etat: "offre_quitus_retiree", archived, skipped };
}

export async function companyHasQuitus(companyId) {
  const row = await getCompanyRecord(companyId);
  return Boolean(row?.with_quitus);
}

export async function updateCompanyQuitusOffer(
  companyId,
  withQuitus,
  audit = {},
  options = {},
) {
  const id = Number(companyId);
  await assertCompanyExists(id);
  const enabled = Boolean(withQuitus);
  const propagateToSubsidiaries = options.propagateToSubsidiaries !== false;

  const before = await getCompanyRecord(id);

  await tx(async (db) => {
    await db.run(
      `UPDATE companies
       SET with_quitus = ?,
           quitus_societe_id = CASE WHEN ? = 1 THEN quitus_societe_id ELSE NULL END,
           quitus_link_json = CASE WHEN ? = 1 THEN quitus_link_json ELSE NULL END,
           quitus_archived_at = CASE WHEN ? = 1 THEN NULL ELSE quitus_archived_at END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [enabled ? 1 : 0, enabled ? 1 : 0, enabled ? 1 : 0, enabled ? 1 : 0, id],
    );

    if (!enabled) {
      for (const key of QUITUS_DEPENDENT_MODULES) {
        await db.run(
          `INSERT INTO company_modules (company_id, module_key, enabled)
           VALUES (?, ?, 0)
           ON CONFLICT(company_id, module_key) DO UPDATE SET enabled = 0`,
          [id, key],
        );
      }
    } else {
      for (const key of QUITUS_INCLUDED_MODULES) {
        await db.run(
          `INSERT INTO company_modules (company_id, module_key, enabled)
           VALUES (?, ?, 1)
           ON CONFLICT(company_id, module_key) DO UPDATE SET enabled = 1`,
          [id, key],
        );
      }
    }
  });

  // Siège : propage l'offre Quitus vers les filiales (sans boucle).
  if (
    propagateToSubsidiaries &&
    before?.company_type === HOLDING
  ) {
    try {
      const { syncSubsidiariesFromHolding } = await import("./groupService.js");
      await syncSubsidiariesFromHolding(id, audit);
    } catch {
      /* ignore sync errors — l'offre siège est déjà à jour */
    }
  }

  await logActivity({
    type: enabled ? "company_quitus_enabled" : "company_quitus_disabled",
    label: enabled ? "Offre Quitus activée" : "Offre Quitus désactivée",
    detail: `Entreprise #${id}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  return getCompanyById(id);
}

export async function getCompanyQuitusLink(companyId) {
  const row = await getCompanyRecord(companyId);
  if (!row) {
    const err = new Error("Entreprise introuvable");
    err.status = 404;
    throw err;
  }
  if (!row.with_quitus) {
    return {
      withQuitus: false,
      societeId: null,
      link: null,
      quitusGie: null,
    };
  }
  const link = parseQuitusLinkJson(row.quitus_link_json);
  return {
    withQuitus: true,
    societeId: row.quitus_societe_id || link?.societeId || null,
    link,
    quitusGie: null,
  };
}

/**
 * Lit Quitus GET /societes/{id}/gie et active les modules GIE correspondants.
 * @returns {Promise<{ synced: boolean, reason?: string, modules?: string[], status?: object, message?: string }>}
 */
export async function syncModulesFromQuitusGie(companyId, audit = {}) {
  const id = Number(companyId);
  const link = await getCompanyQuitusLink(id);
  if (!link.withQuitus || !link.societeId) {
    return { synced: false, reason: "no_link" };
  }

  let status;
  try {
    status = await getQuitusGieStatus(link.societeId);
  } catch (err) {
    return {
      synced: false,
      reason: "quitus_error",
      message: err.message || "Impossible de lire l'état GIE Quitus",
    };
  }

  if (!status?.active) {
    return { synced: false, reason: "inactive", status };
  }

  const modules = sanitizeModulesForOffer(status.gie_modules || [], true);
  if (modules.length === 0) {
    return { synced: false, reason: "no_modules", status };
  }

  await updateCompanyModules(id, modules);

  await logActivity({
    type: "company_modules_synced_quitus",
    label: "Modules alignés sur Quitus",
    detail: `Entreprise #${id} → ${modules.join(", ")}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  return { synced: true, modules, status };
}

export async function setCompanyQuitusLink(companyId, payload = {}, audit = {}) {
  const id = Number(companyId);
  const row = await getCompanyRecord(id);
  if (!row || row.deleted_at) {
    const err = new Error("Entreprise introuvable");
    err.status = 404;
    throw err;
  }

  // Association = besoin de l'offre GIE + Quitus : on l'active si absente.
  if (!row.with_quitus) {
    await updateCompanyQuitusOffer(id, true, audit);
  }

  const societeId = String(payload.societeId || payload.id || "").trim();
  if (!societeId) {
    const err = new Error("Choisissez une société Quitus");
    err.status = 400;
    throw err;
  }

  const link = {
    companyId: String(id),
    societeId,
    legalName: String(payload.legalName || "").trim(),
    currencyCode: String(payload.currencyCode || "").trim(),
    countryCode: String(payload.countryCode || "").trim(),
    groupeId: String(payload.groupeId || "").trim(),
    groupeLibelle: String(payload.groupeLibelle || "").trim(),
    filialeCode: String(payload.filialeCode || "").trim(),
    filialeNom: String(payload.filialeNom || "").trim(),
    linkedAt: new Date().toISOString(),
  };

  await run(
    `UPDATE companies
     SET quitus_societe_id = ?, quitus_link_json = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [societeId, JSON.stringify(link), id],
  );

  await logActivity({
    type: "company_quitus_linked",
    label: "Société Quitus liée",
    detail: `${link.legalName || societeId} → entreprise #${id}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  let sync = { synced: false, reason: "skipped" };
  try {
    sync = await syncModulesFromQuitusGie(id, audit);
  } catch (err) {
    sync = {
      synced: false,
      reason: "error",
      message: err.message || "Sync modules échouée",
    };
  }

  // Siège ou mère désormais relié : ses mères / filiales en attente peuvent être créées dans Quitus.
  let enfantsQuitus = [];
  if (row.company_type === HOLDING || row.company_type === MOTHER) {
    try {
      const { demanderQuitusPourEnfants } = await import("./groupService.js");
      enfantsQuitus = await demanderQuitusPourEnfants(id, audit);
    } catch {
      enfantsQuitus = [];
    }
  }

  const current = await getCompanyQuitusLink(id);
  return {
    ...current,
    quitusGie: sync.status || null,
    sync,
    enfantsQuitus,
  };
}

export async function clearCompanyQuitusLink(companyId, audit = {}) {
  const id = Number(companyId);
  await assertCompanyExists(id);

  await run(
    `UPDATE companies
     SET quitus_societe_id = NULL, quitus_link_json = NULL, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [id],
  );

  await logActivity({
    type: "company_quitus_unlinked",
    label: "Lien Quitus retiré",
    detail: `Entreprise #${id}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  return getCompanyQuitusLink(id);
}

/**
 * Retire le lien des entreprises GIE reliées à cette société Quitus (correction super-admin Quitus).
 * @returns {Promise<number[]>} ids des entreprises GIE déliées
 */
export async function unlinkCompaniesByQuitusId(quitusSocieteId, audit = {}) {
  const id = String(quitusSocieteId || "").trim();
  if (!id) return [];
  const rows = await many(
    "SELECT id FROM companies WHERE quitus_societe_id = ? AND deleted_at IS NULL",
    [id],
  );
  const deliees = [];
  for (const row of rows) {
    await clearCompanyQuitusLink(row.id, audit);
    deliees.push(row.id);
  }
  return deliees;
}

export async function updateCompanyModules(companyId, modules) {
  const id = Number(companyId);
  await assertCompanyExists(id);
  const withQuitus = await companyHasQuitus(id);
  const enabledSet = new Set(sanitizeModulesForOffer(modules, withQuitus));

  await tx(async (db) => {
    for (const key of DEFAULT_COMPANY_MODULES) {
      await db.run(
        `INSERT INTO company_modules (company_id, module_key, enabled)
         VALUES (?, ?, ?)
         ON CONFLICT(company_id, module_key) DO UPDATE SET
           enabled = excluded.enabled,
           source = CASE WHEN excluded.enabled = 0 THEN NULL ELSE company_modules.source END,
           granted_at = CASE WHEN excluded.enabled = 0 THEN NULL ELSE company_modules.granted_at END`,
        [id, key, enabledSet.has(key) ? 1 : 0],
      );
    }
  });

  return getCompanyById(id);
}

/**
 * Fusionne des modules complémentaires envoyés par Quitus sur l'entreprise GIE liée.
 * Union stricte (actifs ∪ nouveaux) : ne retire jamais un module déjà actif.
 * Retourne null si aucune entreprise GIE n'est encore reliée à ce dossier Quitus.
 */
export async function mergeCompanyModulesByQuitusId(
  quitusSocieteId,
  incomingModules = [],
  audit = {},
) {
  const qid = String(quitusSocieteId || "").trim();
  if (!qid) return null;
  const row = await one(
    "SELECT id, name, status FROM companies WHERE quitus_societe_id = ? AND deleted_at IS NULL LIMIT 1",
    [qid],
  );
  if (!row) return null;
  if (row.status !== "active") {
    const err = new Error("Entreprise GIE inactive ou archivée");
    err.status = 409;
    throw err;
  }

  const actifs = await getEnabledModuleKeys(row.id);
  const propres = sanitizeModulesForOffer(incomingModules, true);
  const ajoutes = propres.filter((key) => !actifs.includes(key));
  const union = [...actifs, ...ajoutes];

  if (ajoutes.length > 0) {
    await updateCompanyModules(row.id, union);
    const maintenant = new Date().toISOString();
    for (const key of ajoutes) {
      await run(
        "UPDATE company_modules SET source = 'quitus', granted_at = ? WHERE company_id = ? AND module_key = ?",
        [maintenant, row.id, key],
      );
    }
    await logActivity({
      type: "company_modules_merged_from_quitus",
      label: "Modules GIE ajoutés depuis Quitus",
      detail: `${row.name} : +${ajoutes.join(", ")}`,
      actorId: audit.actorId,
      actorName: audit.actorName || "Quitus",
      ipAddress: audit.ipAddress,
    });
  }

  return { companyId: row.id, added: ajoutes, modules: union };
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
  // Consultation en lecture seule par l'admin du groupe : permise même suspendue.
  if (row.status !== "active" && !isImpersonationSession()) {
    const err = new Error("L'accès à cette entreprise est suspendu");
    err.status = 403;
    throw err;
  }
}

/** Même règle que le menu : sans paramétrage, les modules par défaut s'appliquent. */
export async function isModuleEnabled(companyId, moduleKey) {
  return (await getEnabledModuleKeys(companyId)).includes(moduleKey);
}

export async function getEnabledModuleKeys(companyId) {
  const withQuitus = await companyHasQuitus(companyId);
  const rows = await many(
    `SELECT module_key, enabled FROM company_modules WHERE company_id = ? ORDER BY module_key`,
    [Number(companyId)],
  );

  const enabled = !rows.length
    ? [...DEFAULT_COMPANY_MODULES]
    : rows.filter((row) => row.enabled).map((row) => row.module_key);

  return sanitizeModulesForOffer(enabled, withQuitus);
}
