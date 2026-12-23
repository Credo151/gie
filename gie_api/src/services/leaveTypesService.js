import { many, one, run, tx } from "../db/client.js";
import {
  computeLeaveBalances,
  DEFAULT_LEAVE_TYPES,
  normalizeLeaveLabel,
  summarizeLeaveBalances,
} from "../domain/congesSolde.js";

const MAX_DAYS = 366;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function mapLeaveTypeRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    label: row.label,
    annualDays: row.annual_days == null ? null : Number(row.annual_days),
    carryOverMax: Number(row.carry_over_max) || 0,
    deductibleFromAnnual: Number(row.deductible_from_annual) === 1,
    isActive: Number(row.is_active) === 1,
    sortOrder: Number(row.sort_order) || 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function ensureDefaultLeaveTypes(companyId) {
  const existing = await one("SELECT id FROM leave_types WHERE company_id = ? LIMIT 1", [
    companyId,
  ]);
  if (existing) return;

  await tx(async (db) => {
    const again = await db.one("SELECT id FROM leave_types WHERE company_id = ? LIMIT 1", [
      companyId,
    ]);
    if (again) return;
    for (const [index, type] of DEFAULT_LEAVE_TYPES.entries()) {
      await db.run(
        `INSERT INTO leave_types
           (company_id, label, annual_days, carry_over_max, deductible_from_annual, is_active, sort_order)
         VALUES (?, ?, ?, ?, ?, 1, ?)`,
        [
          companyId,
          type.label,
          type.annualDays,
          type.carryOverMax,
          type.deductibleFromAnnual ? 1 : 0,
          index,
        ],
      );
    }
  });
}

export async function listLeaveTypes(companyId, { activeOnly = false } = {}) {
  await ensureDefaultLeaveTypes(companyId);
  const rows = await many(
    `SELECT * FROM leave_types WHERE company_id = ?${activeOnly ? " AND is_active = 1" : ""}
     ORDER BY sort_order ASC, id ASC`,
    [companyId],
  );
  return rows.map(mapLeaveTypeRow);
}

async function getLeaveType(companyId, id) {
  return mapLeaveTypeRow(
    await one("SELECT * FROM leave_types WHERE id = ? AND company_id = ?", [Number(id), companyId]),
  );
}

function parseDays(value, field, { nullable }) {
  if (value == null || value === "") {
    if (nullable) return null;
    return 0;
  }
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > MAX_DAYS) {
    throw httpError(400, `${field} : nombre de jours entre 0 et ${MAX_DAYS} attendu.`);
  }
  return Math.round(n * 2) / 2;
}

function normalizePayload(payload, current = null) {
  const label =
    payload.label !== undefined ? String(payload.label || "").trim() : current?.label || "";
  if (!label) throw httpError(400, "Le libellé du type de congé est requis.");
  if (label.length > 80) throw httpError(400, "Libellé trop long (80 caractères maximum).");

  const annualDays =
    payload.annualDays !== undefined
      ? parseDays(payload.annualDays, "Quota annuel", { nullable: true })
      : (current?.annualDays ?? null);
  let carryOverMax =
    payload.carryOverMax !== undefined
      ? parseDays(payload.carryOverMax, "Report maximum", { nullable: false })
      : (current?.carryOverMax ?? 0);
  if (annualDays == null) carryOverMax = 0;
  if (annualDays != null && carryOverMax > annualDays) {
    throw httpError(400, "Le report maximum ne peut pas dépasser le quota annuel.");
  }

  const isActive =
    payload.isActive !== undefined ? Boolean(payload.isActive) : (current?.isActive ?? true);

  let deductibleFromAnnual =
    payload.deductibleFromAnnual !== undefined
      ? Boolean(payload.deductibleFromAnnual)
      : (current?.deductibleFromAnnual ?? false);
  if (annualDays != null) deductibleFromAnnual = false;

  return { label, annualDays, carryOverMax, deductibleFromAnnual, isActive };
}

/** Comparaison en JS : lower() de SQLite ignore les majuscules accentuées. */
async function congeIdsWithLabel(db, companyId, label) {
  const rows = await db.many("SELECT id, type_conge FROM conges WHERE company_id = ?", [companyId]);
  const key = normalizeLeaveLabel(label);
  return rows.filter((r) => normalizeLeaveLabel(r.type_conge) === key).map((r) => Number(r.id));
}

async function assertLabelFree(companyId, label, exceptId = null) {
  const rows = await many("SELECT id, label FROM leave_types WHERE company_id = ?", [companyId]);
  const clash = rows.find(
    (r) =>
      normalizeLeaveLabel(r.label) === normalizeLeaveLabel(label) &&
      String(r.id) !== String(exceptId),
  );
  if (clash) throw httpError(409, `Le type « ${clash.label} » existe déjà.`);
}

export async function createLeaveType(companyId, payload = {}) {
  await ensureDefaultLeaveTypes(companyId);
  const data = normalizePayload(payload);
  await assertLabelFree(companyId, data.label);
  const last = await one(
    "SELECT MAX(sort_order) AS max_order FROM leave_types WHERE company_id = ?",
    [companyId],
  );
  const { id } = await run(
    `INSERT INTO leave_types
       (company_id, label, annual_days, carry_over_max, deductible_from_annual, is_active, sort_order)
     VALUES (@companyId, @label, @annualDays, @carryOverMax, @deductibleFromAnnual, @isActive, @sortOrder)`,
    {
      companyId,
      ...data,
      deductibleFromAnnual: data.deductibleFromAnnual ? 1 : 0,
      isActive: data.isActive ? 1 : 0,
      sortOrder: (Number(last?.max_order) || 0) + 1,
    },
  );
  return getLeaveType(companyId, id);
}

/** Renommer un type renomme aussi les demandes existantes, pour garder leur décompte. */
export async function updateLeaveType(companyId, id, payload = {}) {
  const current = await getLeaveType(companyId, id);
  if (!current) throw httpError(404, "Type de congé introuvable.");
  const data = normalizePayload(payload, current);
  await assertLabelFree(companyId, data.label, id);

  await tx(async (db) => {
    await db.run(
      `UPDATE leave_types SET
         label = @label,
         annual_days = @annualDays,
         carry_over_max = @carryOverMax,
         deductible_from_annual = @deductibleFromAnnual,
         is_active = @isActive,
         updated_at = CURRENT_TIMESTAMP
       WHERE id = @id AND company_id = @companyId`,
      {
        id: Number(id),
        companyId,
        ...data,
        deductibleFromAnnual: data.deductibleFromAnnual ? 1 : 0,
        isActive: data.isActive ? 1 : 0,
      },
    );
    if (data.label !== current.label) {
      const ids = await congeIdsWithLabel(db, companyId, current.label);
      if (ids.length) {
        await db.run(
          `UPDATE conges SET type_conge = ?, updated_at = CURRENT_TIMESTAMP
           WHERE company_id = ? AND id IN (${ids.map(() => "?").join(", ")})`,
          [data.label, companyId, ...ids],
        );
      }
    }
  });

  return getLeaveType(companyId, id);
}

/** Suppression réservée aux types jamais utilisés ; sinon, les désactiver. */
export async function deleteLeaveType(companyId, id) {
  const current = await getLeaveType(companyId, id);
  if (!current) throw httpError(404, "Type de congé introuvable.");
  const used = await congeIdsWithLabel({ many }, companyId, current.label);
  if (used.length) {
    throw httpError(
      409,
      `Le type « ${current.label} » est utilisé par des demandes : désactivez-le plutôt que de le supprimer.`,
    );
  }
  await run("DELETE FROM leave_types WHERE id = ? AND company_id = ?", [Number(id), companyId]);
  return { ok: true, id: Number(id) };
}

export function parseYear(value) {
  const year = Number(value);
  return Number.isInteger(year) && year >= 2000 && year <= 2100
    ? year
    : new Date().getFullYear();
}

/** Soldes d'un employé pour une année, calculés à partir des types de l'entreprise. */
export async function getEmployeLeaveBalances(companyId, employeId, conges, year) {
  const types = await listLeaveTypes(companyId);
  const balances = computeLeaveBalances({ types, conges, employeId, year });
  return { annee: year, types: balances, summary: summarizeLeaveBalances(balances) };
}
