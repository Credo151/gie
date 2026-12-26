import { many, one, run } from "../db/client.js";
import {
  COMPANY_MODULE_LABELS,
  DEFAULT_COMPANY_MODULES,
  sanitizeModulesForOffer,
} from "../constants/roles.js";
import { HOLDING, STANDALONE } from "../constants/companyTypes.js";
import { REJECTION_REASON_KEYS, REJECTION_REASONS } from "../constants/applicationReasons.js";
import {
  createCompany,
  getCompanyById,
  mergeCompanyModulesByQuitusId,
  setCompanyQuitusLink,
} from "./companiesService.js";
import { logActivity } from "./activityService.js";
import {
  sendApplicationApprovedEmail,
  sendApplicationReceivedApplicantEmail,
  sendApplicationReceivedStaffEmail,
  sendApplicationRejectedEmail,
} from "./mailService.js";
import {
  compactTelephone,
  emailDisponibleQuitus,
  getQuitusGieStatus,
  listQuitusSocietes,
} from "./quitusClient.js";
import { transmettreDemandeQuitus } from "./quitusTiersSync.js";
import { emailDisponibleGie } from "./quitusAutoApproveService.js";
import { SUPER_ADMIN } from "../constants/roles.js";

export const APPLICATION_STATUSES = ["pending", "approved", "rejected"];
export const APPLICATION_SOURCES = ["registration", "demo", "quitus"];

const ALLOWED_TYPES = [STANDALONE, HOLDING];

function httpError(status, message, code) {
  const err = new Error(message);
  err.status = status;
  if (code) err.code = code;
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

function parseDocuments(raw) {
  if (!raw) return {};
  if (typeof raw === "object" && !Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed
        : {};
    } catch {
      return {};
    }
  }
  return {};
}

function normalizeDocuments(raw) {
  const source = parseDocuments(raw);
  const out = {};
  for (const [key, value] of Object.entries(source)) {
    if (!value || typeof value !== "object") continue;
    const fileName = String(value.fileName || "").trim();
    if (!fileName) continue;
    out[String(key)] = {
      key: String(value.key || key),
      label: String(value.label || key).slice(0, 120),
      fileName: fileName.slice(0, 240),
      mimeType: String(value.mimeType || "").slice(0, 80),
      size: Number(value.size) || 0,
      uploadedAt: String(value.uploadedAt || "").slice(0, 40),
      // dataUrl peut être volumineux ; borné pour éviter de saturer la base.
      dataUrl: String(value.dataUrl || "").slice(0, 3_500_000),
    };
  }
  return out;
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
    quitusSocieteId: row.quitus_societe_id || null,
    requestedModules: parseModules(row.requested_modules),
    contactName: row.contact_name,
    contactRole: row.contact_role || "",
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone || "",
    message: row.message || "",
    documents: parseDocuments(row.documents_json),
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
    documents: normalizeDocuments(payload.documents),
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

function splitEmails(raw) {
  return String(raw || "")
    .split(/[,;\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
}

/**
 * Destinataires staff pour l'accusé / alerte nouvelle demande :
 * notifyEmail (paramètres), supportEmail, e-mails des super-admins.
 */
export async function resolveApplicationStaffNotifyEmails(settings) {
  const set = new Set();
  for (const email of splitEmails(settings?.extras?.notifyEmail)) {
    set.add(email);
  }
  for (const email of splitEmails(settings?.supportEmail)) {
    set.add(email);
  }
  try {
    const rows = await many(
      `SELECT email FROM users
       WHERE role = ? AND coalesce(email, '') != ''`,
      [SUPER_ADMIN],
    );
    for (const row of rows || []) {
      for (const email of splitEmails(row.email)) {
        set.add(email);
      }
    }
  } catch {
    // Best-effort : notifyEmail / support suffisent.
  }
  return [...set];
}

async function notifyApplicationReceived(application, audit = {}) {
  if (!application?.contactEmail) return;

  try {
    await sendApplicationReceivedApplicantEmail({
      to: application.contactEmail,
      contactName: application.contactName,
      companyName: application.companyName,
      source: application.source,
    });
  } catch (err) {
    console.error("[mail] accusé candidat:", err?.message || err);
  }

  try {
    const { getPlatformSettings } = await import("./adminPlatformService.js");
    const settings = await getPlatformSettings();
    if (settings?.extras?.notifyNewApplications === false) {
      return;
    }

    const staffEmails = await resolveApplicationStaffNotifyEmails(settings);
    const staffPayload = {
      companyName: application.companyName,
      contactName: application.contactName,
      contactEmail: application.contactEmail,
      source: application.source,
      applicationId: application.id,
      country: application.country,
    };

    const results = [];
    for (const to of staffEmails) {
      // Ne pas renvoyer le même mail au candidat s'il est aussi dans la liste staff.
      if (to === String(application.contactEmail || "").toLowerCase()) continue;
      results.push(await sendApplicationReceivedStaffEmail({ ...staffPayload, to }));
    }

    const delivered = results.filter((r) => r?.sent || r?.simulated);
    await logActivity({
      type: "application_notify",
      label: "Accusé nouvelle demande",
      detail: staffEmails.length
        ? `Accusé staff → ${staffEmails.join(", ")} — ${application.companyName}`
        : `Aucun destinataire staff configuré — ${application.companyName}`,
      actorId: audit.actorId,
      actorName: "Système",
      ipAddress: audit.ipAddress,
    });

    if (!delivered.length && !staffEmails.length) {
      console.warn(
        "[mail] aucune adresse staff pour notifier la demande",
        application.id,
      );
    }
  } catch (err) {
    console.error("[mail] accusé staff:", err?.message || err);
  }
}

/**
 * Offre GIE + Quitus : refuse un e-mail déjà pris dans Quitus (compte, invitation ou demande en attente).
 * Quitus injoignable (null) ne bloque pas : l'e-mail est revérifié à l'approbation, puis par Quitus.
 */
async function assertEmailLibreQuitus(email) {
  if ((await emailDisponibleQuitus(email)) === false) {
    throw httpError(
      409,
      "Cet e-mail a déjà un compte ou une demande en cours dans Quitus : utilisez une autre adresse.",
      "QUITUS_EMAIL_TAKEN",
    );
  }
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

  // Un compte GIE ne sert qu'une entreprise : refus dès le dépôt, pas seulement à l'approbation.
  if (!(await emailDisponibleGie(fields.contactEmail))) {
    throw httpError(
      409,
      "Un compte GIE existe déjà avec cet e-mail. Connectez-vous ou utilisez une autre adresse.",
      "EMAIL_ALREADY_REGISTERED",
    );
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

  if (fields.withQuitus) await assertEmailLibreQuitus(fields.contactEmail);

  const result = await run(
      `INSERT INTO company_applications (
        source, company_name, company_type, country, city, address,
        company_phone, website, employee_count, tax_id, with_quitus, quitus_societe_id,
        requested_modules,
        contact_name, contact_role, contact_email, contact_phone, message,
        documents_json, status
      ) VALUES (
        @source, @companyName, @companyType, @country, @city, @address,
        @companyPhone, @website, @employeeCount, @taxId, @withQuitus, @quitusSocieteId,
        @requestedModules,
        @contactName, @contactRole, @contactEmail, @contactPhone, @message,
        @documentsJson, 'pending'
      )`,
    {
      ...fields,
      withQuitus: fields.withQuitus ? 1 : 0,
      quitusSocieteId: null,
      requestedModules: JSON.stringify(fields.requestedModules),
      documentsJson: JSON.stringify(fields.documents || {}),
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

  // Accusé candidat + alerte super-admin (best-effort, ne bloque pas le dépôt).
  await notifyApplicationReceived(created, audit);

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

/**
 * Demande créée par Quitus après approbation (inscription / activation GIE).
 * Idempotent : même quitus_societe_id ou e-mail pending → renvoie l'existant.
 */
export async function createApplicationFromQuitus(payload = {}, audit = {}) {
  const quitusSocieteId = clip(payload.quitusSocieteId || payload.companyId, 80);
  if (!quitusSocieteId) {
    throw httpError(400, "quitusSocieteId requis");
  }

  const incomingModules = parseModules(
    payload.gieModules || payload.requestedModules || payload.modules,
  );

  // Entreprise GIE déjà reliée à ce dossier Quitus : on fusionne les nouveaux modules sans rien retirer.
  const merged = await mergeCompanyModulesByQuitusId(
    quitusSocieteId,
    incomingModules,
    audit,
  );
  if (merged) {
    return {
      application: null,
      created: false,
      reason: merged.added.length ? "modules_merged" : "already_active",
      companyId: merged.companyId,
      modulesAdded: merged.added,
      modules: merged.modules,
    };
  }

  const existingBySociete = await one(
    `SELECT * FROM company_applications
     WHERE quitus_societe_id = ?
     ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, id DESC
     LIMIT 1`,
    [quitusSocieteId],
  );
  if (existingBySociete) {
    if (existingBySociete.status === "pending" && incomingModules.length > 0) {
      const actuels = parseModules(existingBySociete.requested_modules);
      const union = sanitizeModulesForOffer([...actuels, ...incomingModules], true);
      if (union.length > actuels.length) {
        await run(
          `UPDATE company_applications
           SET requested_modules = ?, updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`,
          [JSON.stringify(union), existingBySociete.id],
        );
        return {
          application: await getApplicationById(existingBySociete.id),
          created: false,
          reason: "pending_modules_merged",
        };
      }
    }
    return {
      application: mapApplicationRow(existingBySociete),
      created: false,
      reason: existingBySociete.status,
    };
  }

  const contactEmail = clip(
    (payload.contactEmail || payload.email || "").toLowerCase(),
    160,
  );
  if (contactEmail) {
    // Même code que la création automatique (mère / filiale) : refus définitif, Quitus ne relance pas.
    if (!(await emailDisponibleGie(contactEmail))) {
      throw httpError(
        422,
        "Cet e-mail a déjà un compte GIE : choisissez un autre e-mail.",
        "email_deja_utilise",
      );
    }

    const pendingEmail = await one(
      `SELECT * FROM company_applications
       WHERE lower(contact_email) = ? AND status = 'pending'
       LIMIT 1`,
      [contactEmail],
    );
    if (pendingEmail) {
      // Enrichit la demande pending avec le lien Quitus si absente.
      if (!pendingEmail.quitus_societe_id) {
        await run(
          `UPDATE company_applications
           SET quitus_societe_id = ?, with_quitus = 1, source = 'quitus',
               updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`,
          [quitusSocieteId, pendingEmail.id],
        );
        return {
          application: await getApplicationById(pendingEmail.id),
          created: false,
          reason: "pending_email_linked",
        };
      }
      return {
        application: mapApplicationRow(pendingEmail),
        created: false,
        reason: "pending_email",
      };
    }
  }

  const orgType = String(payload.organizationType || payload.companyType || "")
    .trim()
    .toLowerCase();
  const companyType = orgType === HOLDING || orgType === "groupe" ? HOLDING : STANDALONE;
  const modules = sanitizeModulesForOffer(
    parseModules(payload.gieModules || payload.requestedModules || payload.modules),
    true,
  );
  const companyName = clip(
    payload.companyName || payload.legalName || payload.name,
    160,
  );
  const contactName = clip(
    payload.contactName || payload.adminName || companyName,
    120,
  );
  if (!companyName) throw httpError(400, "Nom d'entreprise requis");
  if (!contactName) throw httpError(400, "Nom du contact requis");
  if (!contactEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    throw httpError(400, "Email de contact valide requis");
  }

  const modulesLabel = modules
    .map((key) => COMPANY_MODULE_LABELS[key] || key)
    .join(", ");
  const message = clip(
    payload.message ||
      `Demande transmise depuis Quitus (dossier ${quitusSocieteId}). Modules : ${
        modulesLabel || "à confirmer"
      }.`,
    2000,
  );

  const result = await run(
    `INSERT INTO company_applications (
      source, company_name, company_type, country, city, address,
      company_phone, website, employee_count, tax_id, with_quitus, quitus_societe_id,
      requested_modules,
      contact_name, contact_role, contact_email, contact_phone, message,
      documents_json, status
    ) VALUES (
      'quitus', @companyName, @companyType, @country, @city, @address,
      @companyPhone, @website, @employeeCount, @taxId, 1, @quitusSocieteId,
      @requestedModules,
      @contactName, @contactRole, @contactEmail, @contactPhone, @message,
      '{}', 'pending'
    )`,
    {
      companyName,
      companyType,
      country: clip(payload.country || payload.countryCode, 80),
      city: clip(payload.city, 80),
      address: clip(payload.address || payload.addressLine, 240),
      companyPhone: clip(payload.companyPhone || payload.phone, 40),
      website: clip(payload.website, 160),
      employeeCount: clip(payload.employeeCount, 40),
      taxId: clip(payload.taxId, 40),
      quitusSocieteId,
      requestedModules: JSON.stringify(modules.length ? modules : ["rh"]),
      contactName,
      contactRole: clip(payload.contactRole || "Administrateur", 80),
      contactEmail,
      contactPhone: clip(payload.contactPhone || payload.phone, 40),
      message,
    },
  );

  const created = await getApplicationById(result.id);
  await logActivity({
    type: "application_from_quitus",
    label: "Demande Quitus reçue",
    detail: `${companyName} — ${contactEmail}`,
    actorId: audit.actorId,
    actorName: audit.actorName || "Quitus",
    ipAddress: audit.ipAddress,
  });

  await notifyApplicationReceived(created, audit);

  return { application: created, created: true };
}

/**
 * Importe depuis Quitus les dossiers avec GIE actif encore absents de la file GIE.
 * Utile pour rattraper les approbations déjà faites avant le pont.
 */
export async function syncApplicationsFromQuitus(audit = {}) {
  const societes = await listQuitusSocietes();
  const liste = Array.isArray(societes) ? societes : [];
  const imported = [];
  const skipped = [];

  for (const soc of liste) {
    const societeId = String(soc.id || "").trim();
    if (!societeId) continue;
    // On privilégie l'entreprise holding / mère (pas les filiales seules).
    if (soc.parent_company_id) {
      skipped.push({ societeId, reason: "filiale" });
      continue;
    }
    let status;
    try {
      status = await getQuitusGieStatus(societeId);
    } catch {
      skipped.push({ societeId, reason: "gie_status_error" });
      continue;
    }
    if (!status?.active) {
      skipped.push({ societeId, reason: "gie_inactive" });
      continue;
    }

    try {
      const result = await createApplicationFromQuitus(
        {
          quitusSocieteId: societeId,
          companyName: soc.legal_name || soc.usage_name || soc.name,
          organizationType: soc.organization_type,
          country: soc.country_code,
          city: soc.city,
          address: soc.address_line,
          companyPhone: soc.phone,
          website: soc.website,
          contactEmail: soc.email,
          contactName: soc.usage_name || soc.legal_name || "Administrateur",
          contactPhone: soc.phone,
          gieModules: status.gie_modules || [],
          message: `Import Quitus (source=${status.source || "inconnu"}).`,
        },
        audit,
      );
      if (result.created) imported.push(result.application);
      else skipped.push({ societeId, reason: result.reason });
    } catch (err) {
      skipped.push({ societeId, reason: err.message || "error" });
    }
  }

  return { imported, skipped, scanned: liste.length };
}

export async function approveApplication(
  id,
  { modules, reviewer, note, message, withQuitus: withQuitusOverride, audit = {} } = {},
) {
  const existing = await getApplicationById(id);
  if (!existing) throw httpError(404, "Demande introuvable");
  if (existing.status !== "pending") {
    throw httpError(400, "Cette demande a déjà été traitée");
  }

  // Offre GIE + Quitus si demandée, source Quitus, ou forcée à l'approbation.
  const withQuitus =
    Boolean(existing.withQuitus) ||
    existing.source === "quitus" ||
    Boolean(existing.quitusSocieteId) ||
    withQuitusOverride === true ||
    withQuitusOverride === 1;
  // Avant de créer l'entreprise : sinon Quitus refuserait la demande une fois le compte GIE ouvert.
  if (withQuitus && !existing.quitusSocieteId) await assertEmailLibreQuitus(existing.contactEmail);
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
      address: existing.address,
      phone: existing.contactPhone,
      companyPhone: existing.companyPhone,
      website: existing.website,
      employeeCount: existing.employeeCount,
      taxId: existing.taxId,
      contactRole: existing.contactRole,
      message: existing.message,
      documents: existing.documents,
      email: existing.contactEmail,
      adminEmail: existing.contactEmail,
      adminFullName: existing.contactName,
      modules: grantedModules,
      withQuitus,
    },
    audit,
    // L'e-mail d'approbation (ci-dessous) contient déjà les identifiants.
    { sendCredentialsEmail: false },
  );

  if (withQuitus && existing.quitusSocieteId) {
    try {
      await setCompanyQuitusLink(
        result.company.id,
        {
          societeId: existing.quitusSocieteId,
          legalName: existing.companyName,
          countryCode: existing.country,
          groupeLibelle: existing.companyName,
        },
        audit,
      );
    } catch {
      // Lien best-effort : le compte admin est déjà créé.
    }
  }

  // « Quitus + GIE » choisi à l'inscription mais société pas encore reliée à Quitus :
  // on envoie la demande à Quitus (file d'inscriptions). Le lien revient à l'approbation Quitus.
  // Ne bloque jamais l'approbation GIE.
  let quitusDemande = null;
  if (withQuitus && !existing.quitusSocieteId) {
    quitusDemande = await transmettreDemandeQuitus(result.company.id, {
      gieCompanyId: String(result.company.id),
      companyName: existing.companyName,
      companyType: existing.companyType || "",
      country: existing.country || "",
      city: existing.city || "",
      companyPhone: compactTelephone(existing.companyPhone),
      contactPhone: compactTelephone(existing.contactPhone),
      taxId: existing.taxId || "",
      contactName: existing.contactName || existing.companyName,
      contactEmail: existing.contactEmail,
      gieModules: grantedModules,
    });
  }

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
    userId: adminAccount.id,
    tokenVersion: adminAccount.tokenVersion ?? 0,
  });

  return {
    application: await getApplicationById(id),
    company: result.company,
    quitusDemande,
    adminAccount: {
      ...adminAccount,
      // Mot de passe affiché au super-admin seulement si l'e-mail n'est pas parti.
      temporaryPassword: mail.sent ? undefined : adminAccount.temporaryPassword,
      ...mailOutcome(mail),
    },
  };
}
