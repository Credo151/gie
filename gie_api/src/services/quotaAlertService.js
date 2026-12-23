import { many, run } from "../db/client.js";
import { COMPANY_ADMIN_ROLES, RH_MANAGER } from "../constants/roles.js";
import { QUOTA_ALERT_LEVEL, alertRank, billingPeriod } from "../domain/headcount.js";
import { logActivity } from "./activityService.js";
import { getPlatformSettings } from "./adminPlatformService.js";
import { resolveApplicationStaffNotifyEmails } from "./applicationsService.js";
import { getEmployeeUsage } from "./headcountService.js";
import {
  scheduleDelayedTask,
  sendEmployeeQuotaAlertEmail,
  sendEmployeeQuotaStaffEmail,
} from "./mailService.js";

/*
 * Alertes de quota : l'entreprise est prévenue (notification dans l'application + e-mail
 * à l'administrateur) quand son effectif facturable approche du plafond, l'atteint, le dépasse
 * ou est bloqué. Une alerte par niveau et par mois, jamais en double ni en recul.
 * L'équipe GIE reçoit un e-mail dès le quota atteint, et peut lister les clients concernés.
 */

const NOTIFICATION_TITLE = {
  [QUOTA_ALERT_LEVEL.NEAR]: "Quota d'employés bientôt atteint",
  [QUOTA_ALERT_LEVEL.REACHED]: "Quota d'employés atteint",
  [QUOTA_ALERT_LEVEL.TOLERANCE]: "Quota d'employés dépassé",
  [QUOTA_ALERT_LEVEL.BLOCKED]: "Ajouts d'employés bloqués",
};

const MAX_REQUEST_MESSAGE = 500;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function nowText() {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

/** Comptes de l'entité qui porte le quota (siège ou entreprise autonome). */
async function listCompanyRecipients(rootId) {
  const roles = [...COMPANY_ADMIN_ROLES, RH_MANAGER];
  const rows = await many(
    `SELECT id, email, full_name AS "fullName", role FROM users
     WHERE company_id = ? AND status = 'active' AND role IN (${roles.map(() => "?").join(", ")})`,
    [rootId, ...roles],
  );
  return rows.map((row) => ({
    ...row,
    isAdmin: COMPANY_ADMIN_ROLES.includes(row.role),
  }));
}

async function staffEmails() {
  try {
    return await resolveApplicationStaffNotifyEmails(await getPlatformSettings());
  } catch {
    return [];
  }
}

/**
 * Envoie l'alerte correspondant à l'effectif actuel si elle n'a pas déjà été envoyée ce mois-ci.
 * À appeler après chaque ajout ou réactivation d'employé facturable ; ne lève jamais d'erreur.
 * @returns {Promise<{ level: string, sent: boolean, notified?: number, emailed?: number, staffEmailed?: number } | null>}
 */
export async function checkQuotaAlert(companyId) {
  try {
    const usage = await getEmployeeUsage(companyId);
    const level = usage.alertLevel;
    if (level === QUOTA_ALERT_LEVEL.NONE) return { level, sent: false };

    const rootId = usage.rootCompanyId;
    const period = billingPeriod();
    const already = await many(
      "SELECT level FROM employee_quota_alerts WHERE root_company_id = ? AND period = ?",
      [rootId, period],
    );
    if (already.some((row) => alertRank(row.level) >= alertRank(level))) {
      return { level, sent: false };
    }
    const inserted = await run(
      `INSERT INTO employee_quota_alerts (root_company_id, period, level, sent_at)
       VALUES (?, ?, ?, ?) ON CONFLICT (root_company_id, period, level) DO NOTHING`,
      [rootId, period, level, nowText()],
    );
    if (!inserted.changes) return { level, sent: false };

    const recipients = await listCompanyRecipients(rootId);
    for (const user of recipients) {
      await run(
        `INSERT INTO notifications (company_id, user_id, title, body, href, created_at)
         VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
        [rootId, user.id, NOTIFICATION_TITLE[level], usage.alertMessage, "/admin/rh/employes"],
      );
    }

    const mailInput = {
      companyName: usage.rootCompanyName,
      level,
      message: usage.alertMessage,
      current: usage.current,
      quota: usage.quota,
      hardLimit: usage.hardLimit,
    };
    const adminsWithEmail = recipients.filter((user) => user.isAdmin && user.email);
    for (const user of adminsWithEmail) {
      scheduleDelayedTask(
        () => sendEmployeeQuotaAlertEmail({ ...mailInput, to: user.email, recipientName: user.fullName }),
        0,
      );
    }

    let staffEmailed = 0;
    if (alertRank(level) >= alertRank(QUOTA_ALERT_LEVEL.REACHED)) {
      for (const to of await staffEmails()) {
        scheduleDelayedTask(
          () => sendEmployeeQuotaStaffEmail({ ...mailInput, to, kind: "alert", companyId: rootId }),
          0,
        );
        staffEmailed += 1;
      }
    }

    await logActivity({
      type: "employee_quota_alert",
      label: `Alerte quota d'employés (${level})`,
      detail: `${usage.rootCompanyName} : ${usage.current} employés pour ${usage.quota} prévus`,
    });

    return {
      level,
      sent: true,
      notified: recipients.length,
      emailed: adminsWithEmail.length,
      staffEmailed,
    };
  } catch (err) {
    console.error("[quota-alert]", err.message);
    return null;
  }
}

/**
 * Demande de changement d'offre ou de plafond, adressée à l'équipe GIE (une par jour et par entreprise).
 * @param {{ id?: number, name?: string }} requester
 * @returns {Promise<{ requested: boolean, alreadyRequested?: boolean }>}
 */
export async function requestQuotaUpgrade(companyId, requester = {}, rawMessage = "", audit = {}) {
  const usage = await getEmployeeUsage(companyId);
  if (usage.quota == null) {
    throw httpError(400, "Votre offre n'a pas de plafond d'employés : aucun changement n'est nécessaire.");
  }

  const day = new Date().toISOString().slice(0, 10);
  const inserted = await run(
    `INSERT INTO employee_quota_alerts (root_company_id, period, level, sent_at)
     VALUES (?, ?, 'upgrade_request', ?) ON CONFLICT (root_company_id, period, level) DO NOTHING`,
    [usage.rootCompanyId, day, nowText()],
  );
  if (!inserted.changes) return { requested: false, alreadyRequested: true };

  const requestMessage = String(rawMessage || "").trim().slice(0, MAX_REQUEST_MESSAGE);
  const requesterName = String(requester.name || audit.actorName || "").trim();

  await logActivity({
    type: "employee_quota_upgrade_request",
    label: "Demande de changement d'offre",
    detail: `${usage.rootCompanyName} : ${usage.current} employés pour ${usage.quota} prévus${
      requestMessage ? ` — ${requestMessage}` : ""
    }`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  for (const to of await staffEmails()) {
    scheduleDelayedTask(
      () =>
        sendEmployeeQuotaStaffEmail({
          to,
          kind: "upgrade_request",
          companyId: usage.rootCompanyId,
          companyName: usage.rootCompanyName,
          level: usage.alertLevel,
          message: usage.alertMessage,
          current: usage.current,
          quota: usage.quota,
          hardLimit: usage.hardLimit,
          requesterName,
          requestMessage,
        }),
      0,
    );
  }
  return { requested: true };
}

/** Clients (entités racines) proches du plafond, atteints, dépassés ou bloqués, les plus graves d'abord. */
export async function listQuotaAlerts() {
  const roots = await many(
    `SELECT id FROM companies
     WHERE parent_id IS NULL AND deleted_at IS NULL AND employee_quota IS NOT NULL`,
  );
  const alerts = [];
  for (const { id } of roots) {
    const usage = await getEmployeeUsage(id);
    if (usage.alertLevel === QUOTA_ALERT_LEVEL.NONE) continue;
    alerts.push({
      companyId: usage.rootCompanyId,
      name: usage.rootCompanyName,
      level: usage.alertLevel,
      current: usage.current,
      peak: usage.peak,
      quota: usage.quota,
      hardLimit: usage.hardLimit,
      overage: usage.overage,
      entitiesCount: usage.entitiesCount,
      usagePct: Math.round((usage.current / usage.quota) * 100),
      message: usage.alertMessage,
    });
  }
  return alerts.sort(
    (a, b) => alertRank(b.level) - alertRank(a.level) || b.usagePct - a.usagePct,
  );
}
