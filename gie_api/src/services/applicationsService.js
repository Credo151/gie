import { many, one, run } from "../db/client.js";
import {
  COMPANY_MODULE_LABELS,
  DEFAULT_COMPANY_MODULES,
  sanitizeModulesForOffer,
} from "../constants/roles.js";
import { HOLDING, STANDALONE } from "../constants/companyTypes.js";
import { REJECTION_REASON_KEYS, REJECTION_REASONS } from "../constants/applicationReasons.js";
import { createCompany } from "./companiesService.js";
import { logActivity } from "./activityService.js";
import {
  sendApplicationApprovedEmail,
  sendApplicationRejectedEmail,
} from "./mailService.js";

export const APPLICATION_STATUSES = ["pending", "approved", "rejected"];
export const APPLICATION_SOURCES = ["registration", "demo"];

const ALLOWED_TYPES = [STANDALONE, HOLDING];

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function clip(value, max) {
  return String(value || "").trim().slice(0, max);
}

function parseModules(raw) {
  if (Array.isArray(raw)) {
    return raw
      .map((key) => String(key || "").trim())
      .filter((key) => DEFAULT_COMPANY_MODULES.includes(key));
  }
  if (typeof raw === "string") {
    try {
      return parseModules(JSON.parse(raw));
    } catch {
      return [];
    }
  }
  return [];
}

export function mapApplicationRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    source: row.source || "registration",
    companyName: row.company_name,
    companyType: row.company_type || STANDALONE,
    country: row.country || "",
    city: row.city || "",
    address: row.address || "",
    companyPhone: row.company_phone || "",
    website: row.website || "",
    employeeCount: row.employee_count || "",
    taxId: row.tax_id || "",
    withQuitus: Boolean(row.with_quitus),
    requestedModules: parseModules(row.requested_modules),
    contactName: row.contact_name,
    contactRole: row.contact_role || "",
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone || "",
    message: row.message || "",
    status: row.status,
    reviewNote: row.review_note || "",
    rejectionReasons: parseRejectionReasons(row.rejection_reasons),
    candidateMessage: row.candidate_message || "",
    reviewedAt: row.reviewed_at,
    reviewedBy: row.reviewed_by,
    companyId: row.company_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizePayload(payload = {}, source = "registration") {
  const companyType = ALLOWED_TYPES.includes(payload.companyType)
    ? payload.companyType
    : STANDALONE;
  const withQuitus = Boolean(
    payload.withQuitus === true ||
      payload.withQuitus === 1 ||
      payload.withQuitus === "true" ||
      payload.offer === "gie_quitus",
  );
  const requestedModules = sanitizeModulesForOffer(
    parseModules(payload.requestedModules),
    withQuitus,
  );
  const resolvedSource = APPLICATION_SOURCES.includes(source)
    ? source
    : "registration";

  return {
    source: resolvedSource,
    companyName: clip(payload.companyName || payload.company, 160),
    companyType,
    country: clip(payload.country, 80),
    city: clip(payload.city, 80),
    address: clip(payload.address, 240),
    companyPhone: clip(payload.companyPhone, 40),
    website: clip(payload.website, 160),
    employeeCount: clip(payload.employeeCount, 40),
    taxId: clip(payload.taxId, 40),
    withQuitus,
    requestedModules:
      requestedModules.length > 0 ? requestedModules : ["rh"],
    contactName: clip(payload.contactName || payload.name, 120),
    contactRole: clip(payload.contactRole || payload.role, 80),
    contactEmail: clip(
      (payload.contactEmail || payload.email || "").toLowerCase(),
      160,
    ),
    contactPhone: clip(payload.contactPhone, 40),
    message: clip(payload.message, 2000),
  };
}

export async function listApplications(filters = {}) {
  let sql = `SELECT * FROM company_applications WHERE 1 = 1`;
  const params = [];

  if (filters.status && APPLICATION_STATUSES.includes(filters.status)) {
    sql += " AND status = ?";
    params.push(filters.status);
  }
  if (filters.source && APPLICATION_SOURCES.includes(filters.source)) {
    sql += " AND source = ?";
    params.push(filters.source);
  }

  sql += ` ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
            created_at DESC, id DESC`;

  return (await many(sql, params)).map(mapApplicationRow);
}

export async function getApplicationById(id) {
  const row = await one("SELECT * FROM company_applications WHERE id = ?", [Number(id)]);
  return mapApplicationRow(row);
}

export async function countPendingApplications() {
  const row = await one(
    `SELECT COUNT(*) AS n FROM company_applications WHERE status = 'pending'`,
  );
  return row?.n ?? 0;
}

export async function createApplication(payload, source = "registration", audit = {}) {
  const fields = normalizePayload(payload, source);

  if (!fields.companyName) {
    throw httpError(400, "Le nom de l'entreprise est requis");
  }
  if (!fields.contactName) {
    throw httpError(400, "Le nom du contact est requis");
  }
  if (!fields.contactEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.contactEmail)) {
    throw httpError(400, "Un email de contact valide est requis");
  }

  if (source === "registration" && !fields.country) {
    throw httpError(400, "Le pays est requis");
  }
  if (source === "registration" && !fields.companyPhone) {
    throw httpError(400, "Le téléphone de l'entreprise est requis");
  }

  const duplicate = await one(
    `SELECT id FROM company_applications
     WHERE lower(contact_email) = ? AND status = 'pending'`,
    [fields.contactEmail],
  );
  if (duplicate) {
    throw httpError(
      409,
      "Une demande est déjà en cours d'examen pour cet email",
    );
  }

  const result = await run(
      `INSERT INTO company_applications (
        source, company_name, company_type, country, city, address,
        company_phone, website, employee_count, tax_id, with_quitus, requested_modules,
        contact_name, contact_role, contact_email, contact_phone, message, status
      ) VALUES (
        @source, @companyName, @companyType, @country, @city, @address,
        @companyPhone, @website, @employeeCount, @taxId, @withQuitus, @requestedModules,
        @contactName, @contactRole, @contactEmail, @contactPhone, @message, 'pending'
      )`,
    {
      ...fields,
      withQuitus: fields.withQuitus ? 1 : 0,
      requestedModules: JSON.stringify(fields.requestedModules),
    },
  );

  const created = await getApplicationById(result.id);
  await logActivity({
    type: "application_submitted",
    label:
      source === "demo" ? "Demande de démonstration" : "Demande d'inscription",
    detail: `${fields.companyName} — ${fields.contactName}`,
    actorId: audit.actorId,
    actorName:
      audit.actorName && audit.actorName !== "—"
        ? audit.actorName
        : fields.contactName,
    ipAddress: audit.ipAddress,
  });
  return created;
}

function parseRejectionReasons(raw) {
  let list = raw;
  if (typeof raw === "string") {
    try {
      list = JSON.parse(raw);
    } catch {
      list = [];
    }
  }
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map(String))].filter((key) => REJECTION_REASON_KEYS.includes(key));
}

function mailOutcome(mail) {
  return {
    emailSent: Boolean(mail?.sent),
    emailSimulated: Boolean(mail?.simulated),
    emailError: mail?.error || null,
  };
}

export async function rejectApplication(
  id,
  { reasons, message, note, reviewer, audit = {} } = {},
) {
  const existing = await getApplicationById(id);
  if (!existing) throw httpError(404, "Demande introuvable");
  if (existing.status !== "pending") {
    throw httpError(400, "Cette demande a déjà été traitée");
  }

  const reasonKeys = parseRejectionReasons(reasons);
  const candidateMessage = clip(message, 1500);
  if (!reasonKeys.length) {
    throw httpError(400, "Indiquez au moins un motif de refus");
  }
  if (reasonKeys.includes("other") && !candidateMessage) {
    throw httpError(400, "Précisez le motif « Autre » dans le message au candidat");
  }

  await run(
      `UPDATE company_applications SET
        status = 'rejected',
        rejection_reasons = ?,
        candidate_message = ?,
        review_note = ?,
        reviewed_at = CURRENT_TIMESTAMP,
        reviewed_by = ?,
        updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
    [
      JSON.stringify(reasonKeys),
      candidateMessage || null,
      clip(note, 500) || null,
      clip(reviewer, 80) || null,
      Number(id),
    ],
  );

  await logActivity({
    type: "application_rejected",
    label: "Demande refusée",
    detail: existing.companyName,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  const mail = await sendApplicationRejectedEmail({
    to: existing.contactEmail,
    contactName: existing.contactName,
    companyName: existing.companyName,
    reasons: reasonKeys.map((key) => REJECTION_REASONS[key]),
    message: candidateMessage,
  });

  return { ...(await getApplicationById(id)), ...mailOutcome(mail) };
}

export async function approveApplication(
  id,
  { modules, reviewer, note, message, audit = {} } = {},
) {
  const existing = await getApplicationById(id);
  if (!existing) throw httpError(404, "Demande introuvable");
  if (existing.status !== "pending") {
    throw httpError(400, "Cette demande a déjà été traitée");
  }

  const withQuitus = Boolean(existing.withQuitus);
  const chosenModules = sanitizeModulesForOffer(parseModules(modules), withQuitus);
  const grantedModules = chosenModules.length
    ? chosenModules
    : sanitizeModulesForOffer(existing.requestedModules, withQuitus);
  const result = await createCompany(
    {
      name: existing.companyName,
      companyType: existing.companyType,
      country: existing.country,
      city: existing.city,
      adminEmail: existing.contactEmail,
      adminFullName: existing.contactName,
      modules: grantedModules,
      withQuitus,
    },
    audit,
  );

  const candidateMessage = clip(message, 1500);
  await run(
      `UPDATE company_applications SET
        status = 'approved',
        candidate_message = ?,
        review_note = ?,
        reviewed_at = CURRENT_TIMESTAMP,
        reviewed_by = ?,
        company_id = ?,
        updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
    [
      candidateMessage || null,
      clip(note, 500) || null,
      clip(reviewer, 80) || null,
      result.company.id,
      Number(id),
    ],
  );

  await logActivity({
    type: "application_approved",
    label: "Demande approuvée",
    detail: existing.companyName,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  const { adminAccount } = result;
  const mail = await sendApplicationApprovedEmail({
    to: adminAccount.email,
    contactName: existing.contactName,
    companyName: existing.companyName,
    username: adminAccount.username,
    temporaryPassword: adminAccount.temporaryPassword,
    modules: grantedModules.map((key) => COMPANY_MODULE_LABELS[key] || key),
    message: candidateMessage,
  });

  return {
    application: await getApplicationById(id),
    company: result.company,
    adminAccount: {
      ...adminAccount,
      // Mot de passe affiché au super-admin seulement si l'e-mail n'est pas parti.
      temporaryPassword: mail.sent ? undefined : adminAccount.temporaryPassword,
      ...mailOutcome(mail),
    },
  };
}
