import bcrypt from "bcryptjs";
import { config } from "../config.js";
import { one, tx } from "../db/client.js";
import { EMPLOYEE } from "../constants/roles.js";
import { logActivity } from "./activityService.js";
import { applyEmployeeEmailChange } from "./employesService.js";
import {
  sendEmailChangeConfirmationEmail,
  sendEmailChangeNoticeEmail,
} from "./mailService.js";
import {
  buildConfirmEmailUrl,
  createEmailChangeToken,
  verifyEmailChangeToken,
} from "../utils/emailChangeToken.js";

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

  return { email: next, userId };
}
