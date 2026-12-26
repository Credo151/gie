/**
 * Changement du login administrateur d'une entreprise liée à Quitus :
 * - avant l'envoi du lien GIE, le nouvel e-mail doit être libre côté Quitus ;
 * - après confirmation GIE, Quitus est prévenu pour mettre à jour le compte
 *   et renvoyer l'invitation à la nouvelle adresse.
 */

import { one } from "../db/client.js";
import { COMPANY_ADMIN_ROLES } from "../constants/roles.js";
import { emailDisponibleQuitus } from "./quitusClient.js";
import {
  actualiserContactEmailDemandeEnFile,
  transmettreEmailAdminQuitus,
} from "./quitusTiersSync.js";

function httpError(status, message, code) {
  const err = new Error(message);
  err.status = status;
  if (code) err.code = code;
  return err;
}

function normalize(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

async function loadCompanyQuitusState(companyId) {
  if (companyId == null) return null;
  return one(
    `SELECT id, with_quitus AS "withQuitus", quitus_societe_id AS "quitusSocieteId",
            quitus_archived_at AS "quitusArchivedAt", deleted_at AS "deletedAt"
     FROM companies WHERE id = ?`,
    [Number(companyId)],
  );
}

async function findPrimaryAdminId(companyId) {
  const placeholders = COMPANY_ADMIN_ROLES.map(() => "?").join(", ");
  const row = await one(
    `SELECT id FROM users
     WHERE company_id = ? AND role IN (${placeholders})
     ORDER BY CASE WHEN COALESCE(status, 'active') = 'active' THEN 0 ELSE 1 END, id ASC
     LIMIT 1`,
    [Number(companyId), ...COMPANY_ADMIN_ROLES],
  );
  return row?.id ?? null;
}

function companyNeedsQuitusEmailSync(company) {
  return Boolean(
    company &&
      !company.deletedAt &&
      Boolean(company.withQuitus) &&
      !company.quitusArchivedAt,
  );
}

/**
 * Refuse le changement si l'entreprise a l'offre Quitus et que le nouvel e-mail
 * n'est pas libre (ou que Quitus est injoignable), comme à la création.
 * Ne s'applique qu'au login de l'administrateur principal : c'est le compte
 * que Quitus utilise comme `contactEmail`.
 */
export async function assertNouvelEmailAdminLibreQuitus(companyId, email, userId = null) {
  if (userId != null) {
    const primaryId = await findPrimaryAdminId(companyId);
    if (primaryId == null || Number(primaryId) !== Number(userId)) return;
  }

  const company = await loadCompanyQuitusState(companyId);
  if (!companyNeedsQuitusEmailSync(company)) return;

  const disponible = await emailDisponibleQuitus(email);
  if (disponible === false) {
    throw httpError(
      422,
      "Cet e-mail a déjà un compte Quitus : choisissez un autre e-mail.",
      "QUITUS_EMAIL_TAKEN",
    );
  }
  if (disponible === null) {
    throw httpError(
      503,
      "Quitus est injoignable : le changement d'e-mail n'a pas été demandé. Réessayez plus tard.",
      "QUITUS_UNREACHABLE",
    );
  }
}

async function isPrimaryCompanyAdmin(userRow) {
  if (!userRow?.company_id) return false;
  if (!COMPANY_ADMIN_ROLES.includes(userRow.role)) return false;
  const primaryId = await findPrimaryAdminId(userRow.company_id);
  return primaryId != null && Number(primaryId) === Number(userRow.id);
}

/**
 * Après confirmation GIE du nouveau login : met à jour une demande encore en file
 * et notifie Quitus. Un échec Quitus ne remet pas en cause le changement GIE.
 */
export async function notifierQuitusChangementEmailAdmin({
  userRow,
  previousEmail,
  newEmail,
}) {
  if (!(await isPrimaryCompanyAdmin(userRow))) {
    return { etat: "non_concerne" };
  }

  const company = await loadCompanyQuitusState(userRow.company_id);
  if (!companyNeedsQuitusEmailSync(company)) {
    return { etat: "non_concerne" };
  }

  const nouvelEmail = normalize(newEmail);
  const ancienEmail = normalize(previousEmail);
  const contactName = String(userRow.full_name || userRow.username || "").trim();

  await actualiserContactEmailDemandeEnFile(
    company.id,
    nouvelEmail,
    contactName,
  );

  const payload = {
    notificationId: `email_admin_gie:${company.id}:${nouvelEmail}`,
    gieCompanyId: String(company.id),
    quitusSocieteId: company.quitusSocieteId || null,
    ancienEmail,
    nouvelEmail,
    contactName,
    renvoyerInvitation: true,
  };

  const result = await transmettreEmailAdminQuitus(company.id, payload);
  if (result.etat !== "envoyee") {
    console.warn(
      `[quitus] changement e-mail admin #${company.id} : ${result.etat}${
        result.message ? ` (${result.message})` : ""
      }`,
    );
  }
  return result;
}
