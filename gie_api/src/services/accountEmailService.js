import bcrypt from "bcryptjs";
import { config } from "../config.js";
import { one, tx } from "../db/client.js";
import { COMPANY_ADMIN_ROLES, EMPLOYEE } from "../constants/roles.js";
import { logActivity } from "./activityService.js";
import { getPlatformSettings } from "./adminPlatformService.js";
import { applyEmployeeEmailChange } from "./employesService.js";
import {
  sendEmailChangeConfirmationEmail,
  sendEmailChangeNoticeEmail,
  sendSubsidiaryAdminEmailChangeEmail,
} from "./mailService.js";
import {
  buildConfirmEmailUrl,
  buildConfirmSubsidiaryAdminEmailUrl,
  createEmailChangeToken,
  createSubsidiaryAdminEmailToken,
  verifyEmailChangeToken,
  verifySubsidiaryAdminEmailToken,
} from "../utils/emailChangeToken.js";
import { PASSWORD_MIN_LENGTH, checkPasswordStrength } from "../utils/password.js";
import {
  assertNouvelEmailAdminLibreQuitus,
  notifierQuitusChangementEmailAdmin,
} from "./quitusAdminEmailSync.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function httpError(status, message, code) {
  const err = new Error(message);
  err.status = status;
  if (code) err.code = code;
  return err;
}

function normalize(value) {
  return String(value || "").trim().toLowerCase();
}

async function isEmailTaken(email, exceptUserId) {
  const row = await one(`SELECT id FROM users WHERE lower(email) = ? AND id <> ?`, [
    email,
    Number(exceptUserId),
  ]);
  return Boolean(row);
}

/**
 * Étape 1 — demande de changement d'e-mail (tous les rôles).
 * Rien n'est modifié : un lien de confirmation part vers la NOUVELLE adresse
 * (preuve qu'elle est joignable) et une alerte vers l'ANCIENNE.
 * @returns {Promise<{ pendingEmail: string, emailSent: boolean, emailSimulated: boolean, confirmationUrl?: string }>}
 */
export async function requestEmailChange(userRow, { currentPassword, newEmail, confirmEmail }) {
  const next = normalize(newEmail);
  const confirm = normalize(confirmEmail);

  if (!next || !confirm || !currentPassword) {
    throw httpError(400, "Tous les champs sont requis");
  }
  if (!EMAIL_PATTERN.test(next)) {
    throw httpError(400, "L'adresse e-mail est invalide");
  }
  if (next !== confirm) {
    throw httpError(400, "La confirmation ne correspond pas au nouvel e-mail");
  }
  if (!bcrypt.compareSync(String(currentPassword), userRow.password_hash)) {
    throw httpError(400, "Le mot de passe actuel est incorrect", "INVALID_CURRENT_PASSWORD");
  }

  const current = normalize(userRow.email);
  if (next === current) {
    throw httpError(400, "Le nouvel e-mail doit être différent de l'actuel");
  }
  if (await isEmailTaken(next, userRow.id)) {
    throw httpError(409, "Un compte existe déjà avec cet e-mail");
  }
  if (COMPANY_ADMIN_ROLES.includes(userRow.role) && userRow.company_id != null) {
    await assertNouvelEmailAdminLibreQuitus(userRow.company_id, next, userRow.id);
  }

  const token = createEmailChangeToken({
    id: userRow.id,
    oldEmail: current,
    newEmail: next,
    tokenVersion: userRow.token_version,
  });
  const confirmUrl = buildConfirmEmailUrl(token);

  const confirmation = await sendEmailChangeConfirmationEmail({
    to: next,
    fullName: userRow.full_name || userRow.username,
    currentEmail: current,
    confirmUrl,
  });

  // Envoi réellement échoué (réseau, clé refusée, domaine non vérifié…) : on le dit,
  // plutôt que d'annoncer un e-mail qui ne partira jamais. Seule l'absence totale
  // de messagerie est tolérée hors production (le lien est alors journalisé).
  if (!confirmation.sent && (config.isProduction || !confirmation.simulated)) {
    throw httpError(
      502,
      "Impossible d'envoyer l'e-mail de confirmation (service de messagerie injoignable ou adresse refusée). Réessayez dans un instant.",
      "EMAIL_NOT_SENT",
    );
  }
  if (!confirmation.sent) {
    console.log(`[email-change] lien de confirmation pour ${next} : ${confirmUrl}`);
  }

  // Alerte à l'ancienne adresse (échec non bloquant : la confirmation fait foi).
  if (current) {
    await sendEmailChangeNoticeEmail({
      to: current,
      fullName: userRow.full_name || userRow.username,
      newEmail: next,
      phase: "requested",
    });
  }

  return {
    pendingEmail: next,
    emailSent: Boolean(confirmation.sent),
    emailSimulated: Boolean(confirmation.simulated),
    ...(!confirmation.sent && !config.isProduction ? { confirmationUrl: confirmUrl } : {}),
  };
}

/**
 * Étape 2 — le lien reçu sur la nouvelle adresse est ouvert : le changement
 * est appliqué (compte + fiche RH pour un employé), les sessions sont révoquées.
 * @returns {Promise<{ email: string, userId: number }>}
 */
export async function confirmEmailChange(rawToken, { ipAddress = "" } = {}) {
  const payload = verifyEmailChangeToken(rawToken);
  const userId = Number(payload.sub);

  const userRow = await one("SELECT * FROM users WHERE id = ?", [userId]);
  if (!userRow || (userRow.status || "active") === "disabled") {
    throw httpError(400, "Compte introuvable ou désactivé", "INVALID_EMAIL_CHANGE_TOKEN");
  }
  if (Number(userRow.token_version || 0) !== Number(payload.tv || 0)) {
    throw httpError(
      400,
      "Ce lien a déjà été utilisé ou n'est plus valide. Refaites la demande de changement d'e-mail.",
      "EMAIL_CHANGE_TOKEN_USED",
    );
  }

  const previous = normalize(userRow.email);
  if (payload.oldEmail && payload.oldEmail !== previous) {
    throw httpError(
      400,
      "Ce lien ne correspond plus à l'e-mail actuel du compte.",
      "INVALID_EMAIL_CHANGE_TOKEN",
    );
  }

  const next = normalize(payload.newEmail);
  if (await isEmailTaken(next, userId)) {
    throw httpError(409, "Un compte existe déjà avec cet e-mail");
  }

  await tx(async (db) => {
    await db.run(
      `UPDATE users
       SET email = ?,
           token_version = COALESCE(token_version, 0) + 1,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [next, userId],
    );

    if (userRow.role === EMPLOYEE && userRow.employee_id != null && userRow.company_id != null) {
      await applyEmployeeEmailChange(db, {
        companyId: userRow.company_id,
        employeId: userRow.employee_id,
        email: next,
      });
    }

    await logActivity(
      {
        type: "email_changed",
        label: "E-mail modifié",
        detail: `${previous} → ${next}`,
        actorId: userId,
        actorName: userRow.full_name || userRow.username,
        ipAddress,
      },
      db,
    );
  });

  if (previous) {
    await sendEmailChangeNoticeEmail({
      to: previous,
      fullName: userRow.full_name || userRow.username,
      newEmail: next,
      phase: "applied",
    });
  }

  await notifierQuitusChangementEmailAdmin({
    userRow: { ...userRow, email: next },
    previousEmail: previous,
    newEmail: next,
  });

  return { email: next, userId };
}

async function loadPendingSubsidiaryAdminChange(rawToken) {
  const payload = verifySubsidiaryAdminEmailToken(rawToken);
  const userId = Number(payload.sub);

  const userRow = await one("SELECT * FROM users WHERE id = ?", [userId]);
  if (!userRow || (userRow.status || "active") === "disabled") {
    throw httpError(
      400,
      "Compte introuvable ou désactivé",
      "INVALID_EMAIL_CHANGE_TOKEN",
    );
  }
  if (Number(userRow.token_version || 0) !== Number(payload.tv || 0)) {
    throw httpError(
      400,
      "Ce lien a déjà été utilisé ou n'est plus valide. Demandez à l'entreprise parente de renvoyer la modification.",
      "EMAIL_CHANGE_TOKEN_USED",
    );
  }

  const previous = normalize(userRow.email);
  if (payload.oldEmail && payload.oldEmail !== previous) {
    throw httpError(
      400,
      "Ce lien ne correspond plus à l'e-mail actuel du compte.",
      "INVALID_EMAIL_CHANGE_TOKEN",
    );
  }

  const next = normalize(payload.newEmail);
  if (await isEmailTaken(next, userId)) {
    throw httpError(409, "Un compte existe déjà avec cet e-mail");
  }

  return { userRow, userId, previous, next };
}

/**
 * Demande de changement du login administrateur d'une filiale / mère, initiée
 * par l'entreprise parente (sans mot de passe actuel). L'ancien login reste
 * actif tant que la nouvelle adresse n'a pas confirmé et défini son mot de passe.
 */
export async function requestSubsidiaryAdminEmailChange({
  adminUser,
  companyName = "",
  parentName = "",
  newEmail,
}) {
  if (!adminUser || (adminUser.status || "active") === "disabled") {
    throw httpError(400, "Le compte administrateur de cette entité est introuvable ou désactivé");
  }

  const next = normalize(newEmail);
  const current = normalize(adminUser.email);

  if (!next || !EMAIL_PATTERN.test(next)) {
    throw httpError(400, "L'adresse e-mail du login administrateur est invalide");
  }
  if (next === current) {
    throw httpError(400, "Le nouvel e-mail doit être différent de l'actuel");
  }
  if (await isEmailTaken(next, adminUser.id)) {
    throw httpError(409, "Un compte existe déjà avec cet e-mail");
  }
  if (adminUser.company_id != null) {
    await assertNouvelEmailAdminLibreQuitus(adminUser.company_id, next, adminUser.id);
  }

  const token = createSubsidiaryAdminEmailToken({
    id: adminUser.id,
    companyId: adminUser.company_id,
    oldEmail: current,
    newEmail: next,
    tokenVersion: adminUser.token_version,
  });
  const confirmUrl = buildConfirmSubsidiaryAdminEmailUrl(token);

  const confirmation = await sendSubsidiaryAdminEmailChangeEmail({
    to: next,
    fullName: adminUser.full_name || adminUser.username,
    companyName,
    parentName,
    currentEmail: current,
    confirmUrl,
  });

  if (!confirmation.sent && (config.isProduction || !confirmation.simulated)) {
    throw httpError(
      502,
      "Impossible d'envoyer l'e-mail de confirmation (service de messagerie injoignable ou adresse refusée). Réessayez dans un instant.",
      "EMAIL_NOT_SENT",
    );
  }
  if (!confirmation.sent) {
    console.log(
      `[subsidiary-admin-email] lien de confirmation pour ${next} : ${confirmUrl}`,
    );
  }

  if (current) {
    try {
      await sendEmailChangeNoticeEmail({
        to: current,
        fullName: adminUser.full_name || adminUser.username,
        newEmail: next,
        phase: "requested",
      });
    } catch {
      /* Ancienne adresse potentiellement erronée : ne bloque pas la demande. */
    }
  }

  return {
    pendingEmail: next,
    emailSent: Boolean(confirmation.sent),
    emailSimulated: Boolean(confirmation.simulated),
    ...(!confirmation.sent && !config.isProduction
      ? { confirmationUrl: confirmUrl }
      : {}),
  };
}

/** Vérifie le lien sans le consommer pour pré-remplir la page de confirmation. */
export async function checkSubsidiaryAdminEmailToken(rawToken) {
  const { userRow, next } = await loadPendingSubsidiaryAdminChange(rawToken);
  const company =
    userRow.company_id != null
      ? await one("SELECT name FROM companies WHERE id = ?", [
          Number(userRow.company_id),
        ])
      : null;
  return {
    email: next,
    companyName: company?.name || "",
  };
}

/** Confirme la nouvelle adresse ET définit le nouveau mot de passe en une étape. */
export async function confirmSubsidiaryAdminEmailAndPassword(
  { token, newPassword, confirmPassword },
  { ipAddress = "" } = {},
) {
  if (!newPassword || !confirmPassword) {
    throw httpError(400, "Tous les champs sont requis");
  }
  if (String(newPassword) !== String(confirmPassword)) {
    throw httpError(
      400,
      "La confirmation ne correspond pas au nouveau mot de passe",
    );
  }

  const { userRow, userId, previous, next } =
    await loadPendingSubsidiaryAdminChange(token);

  let requireStrong = true;
  try {
    const settings = await getPlatformSettings();
    requireStrong = settings?.extras?.requireStrongPasswords !== false;
  } catch {
    requireStrong = true;
  }
  if (requireStrong) {
    const weakness = checkPasswordStrength(newPassword, {
      username: userRow.username,
      email: next,
    });
    if (weakness) throw httpError(400, weakness);
  } else if (String(newPassword).length < PASSWORD_MIN_LENGTH) {
    throw httpError(
      400,
      `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères`,
    );
  }

  const passwordHash = bcrypt.hashSync(String(newPassword), 10);

  await tx(async (db) => {
    await db.run(
      `UPDATE users
       SET email = ?,
           password_hash = ?,
           must_change_password = 0,
           token_version = COALESCE(token_version, 0) + 1,
           password_changed_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [next, passwordHash, userId],
    );

    if (
      userRow.role === EMPLOYEE &&
      userRow.employee_id != null &&
      userRow.company_id != null
    ) {
      await applyEmployeeEmailChange(db, {
        companyId: userRow.company_id,
        employeId: userRow.employee_id,
        email: next,
      });
    }

    await logActivity(
      {
        type: "subsidiary_admin_email_changed",
        label: "Login administrateur filiale confirmé et mot de passe défini",
        detail: `${previous} → ${next}`,
        actorId: userId,
        actorName: userRow.full_name || userRow.username,
        ipAddress,
      },
      db,
    );
  });

  if (previous) {
    try {
      await sendEmailChangeNoticeEmail({
        to: previous,
        fullName: userRow.full_name || userRow.username,
        newEmail: next,
        phase: "applied",
      });
    } catch {
      /* Non bloquant */
    }
  }

  await notifierQuitusChangementEmailAdmin({
    userRow: { ...userRow, email: next },
    previousEmail: previous,
    newEmail: next,
  });

  return { email: next, userId };
}
