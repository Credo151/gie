import { many, one, run } from "../db/client.js";
import {
  BILLABLE_EMPLOYEE_STATUSES,
  QUOTA_ALERT_LEVEL,
  QUOTA_STATUS,
  billingPeriod,
  monthlyPeak,
  overage,
  quotaAlertLevel,
  quotaAlertMessage,
  quotaLimits,
  quotaStatus,
  warnThreshold,
} from "../domain/headcount.js";
import { normalizePlatformExtras } from "./adminPlatformService.js";
import { logActivity } from "./activityService.js";

/*
 * Source unique des effectifs. Une fiche supprimée (deleted_at) ne compte jamais ;
 * « facturable » = statut dans BILLABLE_EMPLOYEE_STATUSES.
 * Le quota est porté par l'entité racine (siège ou entreprise autonome) et couvre
 * tout son groupe : entreprises mères et filiales.
 */

const sharedClient = { many, one, run };
const MAX_GROUP_DEPTH = 4;
const placeholders = (list) => list.map(() => "?").join(", ");

const BILLABLE_SQL_LIST = BILLABLE_EMPLOYEE_STATUSES.map((s) => `'${s}'`).join(", ");

function billableCondition(alias) {
  return `COALESCE(${alias}.statut, 'Actif') IN (${BILLABLE_SQL_LIST})`;
}

function httpError(status, message, extra = {}) {
  const err = new Error(message);
  err.status = status;
  Object.assign(err, extra);
  return err;
}

function nowText() {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

/**
 * Sous-requête SQL : employés non supprimés de l'entreprise `companyColumn`.
 * @param {string} companyColumn colonne SQL (ex. "c.id"), jamais une saisie utilisateur
 */
export function employeesCountSql(companyColumn, { billable = false } = {}) {
  const filter = billable ? ` AND ${billableCondition("e")}` : "";
  return `(SELECT COUNT(*) FROM employes e WHERE e.company_id = ${companyColumn} AND e.deleted_at IS NULL${filter})`;
}

/**
 * Nombre d'employés non supprimés des entreprises données.
 * @param {{ billable?: boolean, statuses?: string[] }} [options]
 */
export async function countEmployees(companyIds, { billable = false, statuses } = {}, db = sharedClient) {
  const ids = [
    ...new Set(
      (Array.isArray(companyIds) ? companyIds : [companyIds])
        .filter((id) => id != null && id !== "")
        .map(Number),
    ),
  ];
  if (ids.length === 0) return 0;

  let sql = `SELECT COUNT(*) AS n FROM employes e
             WHERE e.company_id IN (${placeholders(ids)}) AND e.deleted_at IS NULL`;
  const params = [...ids];
  if (billable) sql += ` AND ${billableCondition("e")}`;
  if (statuses?.length) {
    sql += ` AND COALESCE(e.statut, 'Actif') IN (${placeholders(statuses)})`;
    params.push(...statuses);
  }
  const row = await db.one(sql, params);
  return Number(row?.n) || 0;
}

/** Employés de toute la plateforme (entreprises non supprimées). */
export async function countPlatformEmployees() {
  const row = await one(
    `SELECT COUNT(*) AS n FROM employes e
     JOIN companies c ON c.id = e.company_id
     WHERE e.deleted_at IS NULL AND c.deleted_at IS NULL`,
  );
  return Number(row?.n) || 0;
}

/** Entité qui porte le quota : le siège pour une mère ou une filiale, sinon l'entreprise elle-même. */
export async function resolveBillingRootId(companyId, db = sharedClient) {
  let id = Number(companyId);
  for (let depth = 0; depth < MAX_GROUP_DEPTH; depth += 1) {
    const row = await db.one("SELECT parent_id FROM companies WHERE id = ?", [id]);
    if (!row?.parent_id) return id;
    id = Number(row.parent_id);
  }
  return id;
}

/** Racine + entreprises mères et filiales non supprimées du groupe. */
export async function listBillingScopeIds(rootId, db = sharedClient) {
  const ids = [Number(rootId)];
  let frontier = [Number(rootId)];
  for (let depth = 0; depth < MAX_GROUP_DEPTH && frontier.length > 0; depth += 1) {
    const rows = await db.many(
      `SELECT id FROM companies WHERE parent_id IN (${placeholders(frontier)}) AND deleted_at IS NULL`,
      frontier,
    );
    frontier = rows.map((row) => Number(row.id)).filter((id) => !ids.includes(id));
    ids.push(...frontier);
  }
  return ids;
}

async function readQuotaSettings(db) {
  const row = await db.one(`SELECT settings_json AS "settingsJson" FROM platform_settings WHERE id = 1`);
  let raw = {};
  try {
    raw = row?.settingsJson ? JSON.parse(row.settingsJson) : {};
  } catch {
    raw = {};
  }
  const extras = normalizePlatformExtras(raw);
  return { tolerancePct: extras.employeeQuotaTolerancePct, warnPct: extras.employeeQuotaWarnPct };
}

async function readLimits(rootId, db) {
  const row = await db.one("SELECT employee_quota AS quota FROM companies WHERE id = ?", [rootId]);
  return quotaLimits(row?.quota ?? null, (await readQuotaSettings(db)).tolerancePct);
}

async function readOpeningCount(rootId, period, db) {
  const row = await db.one(
    `SELECT last_count AS "lastCount" FROM employee_headcount_peaks
     WHERE root_company_id = ? AND period < ?
     ORDER BY period DESC LIMIT 1`,
    [rootId, period],
  );
  return Number(row?.lastCount) || 0;
}

/**
 * Enregistre l'effectif facturable courant du groupe et met à jour le pic du mois.
 * À appeler après toute écriture qui change le nombre d'employés facturables.
 */
export async function recordHeadcount(companyId, db = sharedClient) {
  const rootId = await resolveBillingRootId(companyId, db);
  const count = await countEmployees(await listBillingScopeIds(rootId, db), { billable: true }, db);
  const period = billingPeriod();
  const peak = monthlyPeak({ peak: count, openingCount: await readOpeningCount(rootId, period, db) });
  await db.run(
    `INSERT INTO employee_headcount_peaks (root_company_id, period, peak_count, last_count, peak_at, updated_at)
     VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT (root_company_id, period) DO UPDATE SET
       peak_at = CASE WHEN excluded.peak_count > employee_headcount_peaks.peak_count
                      THEN excluded.peak_at ELSE employee_headcount_peaks.peak_at END,
       peak_count = CASE WHEN excluded.peak_count > employee_headcount_peaks.peak_count
                         THEN excluded.peak_count ELSE employee_headcount_peaks.peak_count END,
       last_count = excluded.last_count,
       updated_at = CURRENT_TIMESTAMP`,
    [rootId, period, peak, count, nowText()],
  );
  return { rootId, period, count };
}

/** Pic facturable d'un mois ; pour le mois en cours, l'effectif réel est pris en compte. */
export async function getMonthlyPeak(rootId, period = billingPeriod(), db = sharedClient) {
  const row = await db.one(
    `SELECT peak_count AS "peakCount" FROM employee_headcount_peaks
     WHERE root_company_id = ? AND period = ?`,
    [rootId, period],
  );
  const liveCount =
    period === billingPeriod()
      ? await countEmployees(await listBillingScopeIds(rootId, db), { billable: true }, db)
      : null;
  return monthlyPeak({
    peak: row?.peakCount ?? null,
    openingCount: await readOpeningCount(rootId, period, db),
    liveCount,
  });
}

function scopeLabel(isGroup) {
  return isGroup ? "votre groupe" : "votre offre";
}

/**
 * Contrôle avant d'ajouter `added` employés facturables (dans la transaction de l'appelant).
 * - jusqu'au quota : accepté ;
 * - dans la tolérance : accepté, avec un avertissement à afficher ;
 * - au-delà : refusé (403, code EMPLOYEE_QUOTA_EXCEEDED).
 * @returns {Promise<null | { status: string, quota: number, hardLimit: number, count: number, message: string }>}
 */
export async function assertCanAddBillableEmployees(db, companyId, added = 1) {
  const rootId = await resolveBillingRootId(companyId, db);
  const limits = await readLimits(rootId, db);
  if (limits.quota == null) return null;

  const scopeIds = await listBillingScopeIds(rootId, db);
  const after = (await countEmployees(scopeIds, { billable: true }, db)) + added;
  const status = quotaStatus(after, limits);
  const scope = scopeLabel(scopeIds.length > 1);

  if (status === QUOTA_STATUS.EXCEEDED) {
    throw httpError(
      403,
      `Limite atteinte : ${scope} couvre ${limits.quota} employés (marge de tolérance comprise : ${limits.hardLimit}). Passez à l'offre supérieure pour ajouter des employés.`,
      { code: "EMPLOYEE_QUOTA_EXCEEDED", quota: limits.quota, hardLimit: limits.hardLimit },
    );
  }
  if (status === QUOTA_STATUS.TOLERANCE) {
    return {
      status,
      quota: limits.quota,
      hardLimit: limits.hardLimit,
      count: after,
      message: `Vous avez ${after} employés pour ${limits.quota} prévus par ${scope}. La marge de tolérance s'applique jusqu'à ${limits.hardLimit} ; les employés en plus du quota sont facturés en supplément. Passez à l'offre supérieure pour continuer à recruter sans limite.`,
    };
  }
  return null;
}

/** Utilisation du quota : effectif facturable, pic du mois, surplus, statut. */
export async function getEmployeeUsage(companyId, db = sharedClient) {
  const rootId = await resolveBillingRootId(companyId, db);
  const root = await db.one(
    `SELECT id, name, company_type AS "companyType" FROM companies WHERE id = ?`,
    [rootId],
  );
  if (!root) throw httpError(404, "Entreprise introuvable");

  const scopeIds = await listBillingScopeIds(rootId, db);
  const current = await countEmployees(scopeIds, { billable: true }, db);
  const total = await countEmployees(scopeIds, {}, db);
  const limits = await readLimits(rootId, db);
  const { warnPct } = await readQuotaSettings(db);
  const period = billingPeriod();
  const peak = await getMonthlyPeak(rootId, period, db);
  const alertLevel = quotaAlertLevel(current, limits, warnPct);

  return {
    rootCompanyId: root.id,
    rootCompanyName: root.name,
    rootCompanyType: root.companyType,
    entitiesCount: scopeIds.length,
    period,
    current,
    total,
    peak,
    quota: limits.quota,
    tolerancePct: limits.tolerancePct,
    hardLimit: limits.hardLimit,
    remaining: limits.quota == null ? null : Math.max(0, limits.hardLimit - current),
    overage: overage(peak, limits),
    status: quotaStatus(current, limits),
    warnPct,
    warnThreshold: warnThreshold(limits.quota, warnPct),
    alertLevel,
    alertMessage:
      alertLevel === QUOTA_ALERT_LEVEL.NONE
        ? ""
        : quotaAlertMessage(alertLevel, {
            current,
            quota: limits.quota,
            hardLimit: limits.hardLimit,
            tolerancePct: limits.tolerancePct,
            isGroup: scopeIds.length > 1,
          }),
  };
}

/** Quota d'employés de l'entité racine (null = illimité). */
export async function setEmployeeQuota(companyId, rawQuota, audit = {}) {
  const id = Number(companyId);
  const company = await one(
    "SELECT id, name, parent_id FROM companies WHERE id = ? AND deleted_at IS NULL",
    [id],
  );
  if (!company) throw httpError(404, "Entreprise introuvable");
  if (company.parent_id) {
    throw httpError(
      400,
      "Le quota se définit sur le siège du groupe : il couvre toutes ses entreprises mères et filiales.",
    );
  }

  let quota = null;
  if (rawQuota !== null && rawQuota !== undefined && rawQuota !== "") {
    quota = Number(rawQuota);
    if (!Number.isInteger(quota) || quota < 1 || quota > 1_000_000) {
      throw httpError(400, "Le quota doit être un nombre entier positif (vide = illimité).");
    }
  }

  await run(
    "UPDATE companies SET employee_quota = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    [quota, id],
  );
  // Nouveau plafond : les alertes du mois redeviennent possibles.
  await run("DELETE FROM employee_quota_alerts WHERE root_company_id = ? AND period = ?", [
    id,
    billingPeriod(),
  ]);
  await logActivity({
    type: "company_employee_quota",
    label: "Quota d'employés modifié",
    detail: `${company.name} : ${quota == null ? "illimité" : `${quota} employés`}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });
  return getEmployeeUsage(id);
}
