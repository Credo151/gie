import jwt from "jsonwebtoken";
import { config } from "../config.js";

export const EMAIL_CHANGE_PURPOSE = "email_change";
export const SUBSIDIARY_ADMIN_EMAIL_CHANGE_PURPOSE =
  "subsidiary_admin_email_change";
export const EMAIL_CHANGE_TTL = "24h";

/**
 * Jeton signé envoyé à la NOUVELLE adresse : prouve qu'elle est joignable.
 * Il est lié à la version de session du compte (`tv`) : dès qu'un changement
 * d'e-mail ou de mot de passe est appliqué, tous les jetons en circulation
 * deviennent inutilisables (usage unique, sans colonne supplémentaire en base).
 */
export function createEmailChangeToken({ id, oldEmail, newEmail, tokenVersion = 0 }) {
  return jwt.sign(
    {
      purpose: EMAIL_CHANGE_PURPOSE,
      sub: String(id),
      oldEmail: String(oldEmail || "").trim().toLowerCase(),
      newEmail: String(newEmail || "").trim().toLowerCase(),
      tv: Number(tokenVersion || 0),
    },
    config.jwtSecret,
    { algorithm: config.jwtAlgorithm, expiresIn: EMAIL_CHANGE_TTL },
  );
}

export function verifyEmailChangeToken(rawToken) {
  let payload;
  try {
    payload = jwt.verify(String(rawToken || ""), config.jwtSecret, {
      algorithms: [config.jwtAlgorithm],
    });
  } catch {
    const err = new Error(
      "Lien expiré ou invalide. Refaites la demande de changement d'e-mail.",
    );
    err.status = 400;
    err.code = "INVALID_EMAIL_CHANGE_TOKEN";
    throw err;
  }
  if (
    payload.purpose !== EMAIL_CHANGE_PURPOSE ||
    !payload.sub ||
    !payload.newEmail
  ) {
    const err = new Error("Lien invalide");
    err.status = 400;
    err.code = "INVALID_EMAIL_CHANGE_TOKEN";
    throw err;
  }
  return payload;
}

/** URL publique : /confirmer-email?token=… */
export function buildConfirmEmailUrl(token) {
  const base = config.appPublicUrl.replace(/\/$/, "");
  return `${base}/confirmer-email?token=${encodeURIComponent(token)}`;
}

/**
 * Jeton signé envoyé au NOUVEAU login administrateur d'une filiale / mère,
 * initié par l'entreprise parente : permet de confirmer l'adresse et de
 * définir un nouveau mot de passe en une seule étape (usage unique via `tv`).
 */
export function createSubsidiaryAdminEmailToken({
  id,
  companyId,
  oldEmail,
  newEmail,
  tokenVersion = 0,
}) {
  return jwt.sign(
    {
      purpose: SUBSIDIARY_ADMIN_EMAIL_CHANGE_PURPOSE,
      sub: String(id),
      ...(companyId != null ? { companyId: Number(companyId) } : {}),
      oldEmail: String(oldEmail || "").trim().toLowerCase(),
      newEmail: String(newEmail || "").trim().toLowerCase(),
      tv: Number(tokenVersion || 0),
    },
    config.jwtSecret,
    { algorithm: config.jwtAlgorithm, expiresIn: EMAIL_CHANGE_TTL },
  );
}

export function verifySubsidiaryAdminEmailToken(rawToken) {
  let payload;
  try {
    payload = jwt.verify(String(rawToken || ""), config.jwtSecret, {
      algorithms: [config.jwtAlgorithm],
    });
  } catch {
    const err = new Error(
      "Lien expiré ou invalide. Demandez à l'entreprise parente de renvoyer la modification.",
    );
    err.status = 400;
    err.code = "INVALID_EMAIL_CHANGE_TOKEN";
    throw err;
  }
  if (
    payload.purpose !== SUBSIDIARY_ADMIN_EMAIL_CHANGE_PURPOSE ||
    !payload.sub ||
    !payload.newEmail
  ) {
    const err = new Error("Lien invalide");
    err.status = 400;
    err.code = "INVALID_EMAIL_CHANGE_TOKEN";
    throw err;
  }
  return payload;
}

/** URL publique : /confirmer-email?mode=setup&token=… */
export function buildConfirmSubsidiaryAdminEmailUrl(token) {
  const base = config.appPublicUrl.replace(/\/$/, "");
  return `${base}/confirmer-email?mode=setup&token=${encodeURIComponent(token)}`;
}
