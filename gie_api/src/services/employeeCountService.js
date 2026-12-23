import { many, one, run } from "../db/client.js";
import { COMPANY_ADMIN_ROLES } from "../constants/roles.js";
import {
  employeeCountBandFor,
  employeeCountBandLabel,
  findEmployeeCountBand,
} from "../domain/headcount.js";
import { logActivity } from "./activityService.js";
import { getPlatformSettings } from "./adminPlatformService.js";
import { resolveApplicationStaffNotifyEmails } from "./applicationsService.js";
import { ensureCompanySettings } from "./companySettingsService.js";
import { countEmployees } from "./headcountService.js";
import { scheduleDelayedTask, sendEmployeeCountRequestEmail } from "./mailService.js";

/*
 * Effectif déclaré (tranche choisie à l'inscription). Il sert de repère commercial :
 * l'entreprise ne le modifie plus elle-même, elle soumet une demande que l'équipe GIE
 * accepte ou refuse. Le super-admin peut aussi le corriger directement.
 */

const MAX_REQUEST_MESSAGE = 500;
const SETTINGS_PAGE = "/admin/parametres/entreprise";

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function nowText() {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

function requireBand(value) {
  const band = findEmployeeCountBand(value);
  if (!band) throw httpError(400, "Tranche d'effectif invalide");
  return band;
}

async function requireCompany(companyId) {
  const company = await one("SELECT id, name, deleted_at FROM companies WHERE id = ?", [companyId]);
  if (!company || company.deleted_at) throw httpError(404, "Entreprise introuvable");
  return company;
}

async function readRequestRow(companyId) {
  await ensureCompanySettings(undefined, Number(companyId));
  return one(
    `SELECT employee_count AS "employeeCount",
            employee_count_request AS "requestValue",
            employee_count_request_message AS "requestMessage",
            employee_count_requested_at AS "requestedAt",
            employee_count_requested_by AS "requestedBy"
     FROM company_settings
     WHERE company_id = ? OR (company_id IS NULL AND id = ?)
     LIMIT 1`,
    [companyId, companyId],
  );
}

async function clearRequest(companyId, nextEmployeeCount) {
  const setCount = nextEmployeeCount === undefined ? "" : "employee_count = ?,";
  const params = nextEmployeeCount === undefined ? [] : [nextEmployeeCount];
  await run(
    `UPDATE company_settings
     SET ${setCount}
         employee_count_request = NULL, employee_count_request_message = NULL,
         employee_count_requested_at = NULL, employee_count_requested_by = NULL,
         updated_at = CURRENT_TIMESTAMP
     WHERE company_id = ? OR (company_id IS NULL AND id = ?)`,
    [...params, companyId, companyId],
  );
}

async function notifyCompanyAdmins(companyId, title, body) {
  const roles = COMPANY_ADMIN_ROLES;
  const admins = await many(
    `SELECT id FROM users
     WHERE company_id = ? AND status = 'active' AND role IN (${roles.map(() => "?").join(", ")})`,
    [companyId, ...roles],
  );
  for (const admin of admins) {
    await run(
      `INSERT INTO notifications (company_id, user_id, title, body, href, created_at)
       VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [companyId, admin.id, title, body, SETTINGS_PAGE],
    );
  }
}

async function staffEmails() {
  try {
    return await resolveApplicationStaffNotifyEmails(await getPlatformSettings());
  } catch {
    return [];
  }
}

/**
 * Effectif déclaré d'une entreprise, comparé à ses employés facturables.
 * mismatch = la tranche déclarée ne correspond pas à l'effectif réel.
 */
export async function getDeclaredHeadcount(companyId) {
  const company = await requireCompany(companyId);
  const row = await readRequestRow(company.id);
  const billable = await countEmployees([company.id], { billable: true });
  const declared = String(row?.employeeCount || "").trim();
  const actualBand = employeeCountBandFor(billable);
  return {
    companyId: company.id,
    companyName: company.name,
    employeeCount: declared,
    employeeCountLabel: declared ? employeeCountBandLabel(declared) : "",
    billableCount: billable,
    actualBand: actualBand?.value || null,
    mismatch: Boolean(declared && actualBand && actualBand.value !== declared),
    request: row?.requestValue
      ? {
          value: row.requestValue,
          label: employeeCountBandLabel(row.requestValue),
          message: row.requestMessage || "",
          requestedAt: row.requestedAt || null,
          requestedBy: row.requestedBy || "",
        }
      : null,
  };
}

/** Demande de changement d'effectif déclaré, envoyée à l'équipe GIE (une seule en attente). */
export async function requestEmployeeCountChange(companyId, rawValue, rawMessage = "", audit = {}) {
  const band = requireBand(rawValue);
  const current = await getDeclaredHeadcount(companyId);
  if (band.value === current.employeeCount) {
    throw httpError(400, "C'est déjà votre effectif déclaré.");
  }
  if (current.request?.value === band.value) {
    throw httpError(409, "Cette demande est déjà en attente auprès de l'équipe GIE.");
  }

  const message = String(rawMessage || "").trim().slice(0, MAX_REQUEST_MESSAGE);
  const requesterName = String(audit.actorName || "").trim();
  await run(
    `UPDATE company_settings
     SET employee_count_request = ?, employee_count_request_message = ?,
         employee_count_requested_at = ?, employee_count_requested_by = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE company_id = ? OR (company_id IS NULL AND id = ?)`,
    [band.value, message || null, nowText(), requesterName || null, current.companyId, current.companyId],
  );

  await logActivity({
    type: "employee_count_request",
    label: "Demande de changement d'effectif",
    detail: `${current.companyName} : ${current.employeeCountLabel || "non renseigné"} → ${band.label}${
      message ? ` — ${message}` : ""
    }`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  for (const to of await staffEmails()) {
    scheduleDelayedTask(
      () =>
        sendEmployeeCountRequestEmail({
          to,
          companyId: current.companyId,
          companyName: current.companyName,
          currentLabel: current.employeeCountLabel,
          requestedLabel: band.label,
          billableCount: current.billableCount,
          requesterName,
          requestMessage: message,
        }),
      0,
    );
  }
  return getDeclaredHeadcount(current.companyId);
}

/** Super-admin : fixe l'effectif déclaré ; une demande en attente est considérée comme traitée. */
export async function setDeclaredHeadcount(companyId, rawValue, audit = {}) {
  const band = requireBand(rawValue);
  const current = await getDeclaredHeadcount(companyId);
  const request = current.request;
  await clearRequest(current.companyId, band.value);

  await logActivity({
    type: "employee_count_updated",
    label: request ? "Demande d'effectif traitée" : "Effectif déclaré modifié",
    detail: `${current.companyName} : ${current.employeeCountLabel || "non renseigné"} → ${band.label}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  if (request) {
    const accepted = request.value === band.value;
    await notifyCompanyAdmins(
      current.companyId,
      accepted ? "Changement d'effectif accepté" : "Effectif déclaré mis à jour",
      accepted
        ? `Votre effectif déclaré est désormais « ${band.label} ».`
        : `L'équipe GIE a fixé votre effectif déclaré à « ${band.label} » (demandé : « ${request.label} »).`,
    );
  }
  return getDeclaredHeadcount(current.companyId);
}

/** Super-admin : refuse la demande en attente, l'effectif déclaré ne change pas. */
export async function rejectEmployeeCountRequest(companyId, audit = {}) {
  const current = await getDeclaredHeadcount(companyId);
  if (!current.request) throw httpError(404, "Aucune demande d'effectif en attente");
  await clearRequest(current.companyId);

  await logActivity({
    type: "employee_count_request_rejected",
    label: "Demande d'effectif refusée",
    detail: `${current.companyName} : ${current.request.label} refusé, reste ${current.employeeCountLabel || "non renseigné"}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });
  await notifyCompanyAdmins(
    current.companyId,
    "Changement d'effectif refusé",
    `Votre demande « ${current.request.label} » n'a pas été retenue. Contactez l'équipe GIE pour en savoir plus.`,
  );
  return getDeclaredHeadcount(current.companyId);
}

/** Demandes de changement d'effectif en attente, les plus anciennes d'abord. */
export async function listEmployeeCountRequests() {
  const rows = await many(
    `SELECT c.id AS "companyId", c.name AS "companyName",
            s.employee_count AS "employeeCount",
            s.employee_count_request AS "requestValue",
            s.employee_count_request_message AS "requestMessage",
            s.employee_count_requested_at AS "requestedAt",
            s.employee_count_requested_by AS "requestedBy"
     FROM company_settings s
     JOIN companies c ON c.id = s.company_id
     WHERE s.employee_count_request IS NOT NULL AND c.deleted_at IS NULL
     ORDER BY s.employee_count_requested_at ASC`,
  );
  const result = [];
  for (const row of rows) {
    result.push({
      companyId: row.companyId,
      companyName: row.companyName,
      employeeCountLabel: row.employeeCount ? employeeCountBandLabel(row.employeeCount) : "",
      requestLabel: employeeCountBandLabel(row.requestValue),
      message: row.requestMessage || "",
      requestedAt: row.requestedAt,
      requestedBy: row.requestedBy || "",
      billableCount: await countEmployees([row.companyId], { billable: true }),
    });
  }
  return result;
}
