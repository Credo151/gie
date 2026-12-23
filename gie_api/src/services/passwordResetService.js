import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { one, run } from "../db/client.js";
import { config } from "../config.js";
import { PLATFORM_STAFF_ROLES } from "../constants/roles.js";
import { assertCompanyActive } from "./companiesService.js";
import { getPlatformSettings } from "./adminPlatformService.js";
import { sendPasswordResetEmail } from "./mailService.js";
import { logActivity } from "./activityService.js";
import { PASSWORD_MIN_LENGTH, checkPasswordStrength } from "../utils/password.js";

export const RESET_TTL_MINUTES = 15;
const MAX_CODE_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000;
const RESET_PURPOSE = "password_reset";

function httpError(status, message, code) {
  const err = new Error(message);
  err.status = status;
  if (code) err.code = code;
  return err;
}

function normalizeEmail(email) {
  return String(email || "")
    .trim()
    .toLowerCase();
}

function hashCode(resetUserId, code) {
  return crypto
    .createHmac("sha256", config.jwtSecret)
    .update(`${resetUserId}:${code}`)
    .digest("hex");
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function signResetToken(userRow, resetId) {
  return jwt.sign(
    {
      purpose: RESET_PURPOSE,
      sub: String(userRow.id),
      rid: Number(resetId),
      tv: Number(userRow.token_version || 0),
    },
    config.jwtSecret,
    { algorithm: config.jwtAlgorithm, expiresIn: `${RESET_TTL_MINUTES}m` },
  );
}

function buildResetUrl({ email, token }) {
  const base = config.appPublicUrl.replace(/\/$/, "");
  const params = new URLSearchParams({ email, token });
  return `${base}/mot-de-passe-oublie?${params.toString()}`;
}

async function isAccountUsable(userRow) {
  if (!userRow || (userRow.status || "active") === "disabled") return false;
  if (!PLATFORM_STAFF_ROLES.includes(userRow.role) && userRow.company_id) {
    try {
      await assertCompanyActive(userRow.company_id);
    } catch {
      return false;
    }
  }
  return true;
}

function findUserByEmail(email) {
  return one("SELECT * FROM users WHERE lower(email) = ?", [email]);
}

function findActiveReset(userId) {
  return one(
    `SELECT * FROM password_resets
     WHERE user_id = ? AND used_at IS NULL
     ORDER BY id DESC LIMIT 1`,
    [Number(userId)],
  );
}

function isExpired(resetRow) {
  return !resetRow || Date.parse(resetRow.expires_at) <= Date.now();
}

/**
 * Envoie un code à 4 chiffres + un lien. Ne révèle jamais si le compte existe :
 * l'appelant renvoie toujours la même réponse.
 */
export async function requestPasswordReset(rawEmail, { ipAddress } = {}) {
  const email = normalizeEmail(rawEmail);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw httpError(400, "Adresse e-mail invalide");
  }

  const userRow = await findUserByEmail(email);
  if (!(await isAccountUsable(userRow))) return;

  const previous = await findActiveReset(userRow.id);
  if (previous && Date.now() - Date.parse(previous.created_at) < RESEND_COOLDOWN_MS) return;

  await run("UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL", [
    new Date().toISOString(),
    userRow.id,
  ]);

  const code = String(crypto.randomInt(0, 10000)).padStart(4, "0");
  const now = new Date();
  const { id: resetId } = await run(
    `INSERT INTO password_resets (user_id, code_hash, attempts, expires_at, created_at)
     VALUES (?, ?, 0, ?, ?)`,
    [
      userRow.id,
      hashCode(userRow.id, code),
      new Date(now.getTime() + RESET_TTL_MINUTES * 60 * 1000).toISOString(),
      now.toISOString(),
    ],
  );

  const resetUrl = buildResetUrl({ email, token: signResetToken(userRow, resetId) });
  const mail = await sendPasswordResetEmail({
    to: userRow.email,
    fullName: userRow.full_name || userRow.username,
    code,
    resetUrl,
    expiresInMinutes: RESET_TTL_MINUTES,
  });
  if (mail?.simulated && !config.isProduction) {
    console.log(`[password-reset] ${email} — code ${code} — ${resetUrl}`);
  }

  await logActivity({
    type: "password_reset_requested",
    label: "Réinitialisation du mot de passe demandée",
    detail: userRow.email,
    actorId: userRow.id,
    actorName: userRow.full_name || userRow.username,
    ipAddress,
  });
}

/** Vérifie le code reçu par e-mail et renvoie un jeton de réinitialisation. */
export async function verifyPasswordResetCode(rawEmail, rawCode) {
  const email = normalizeEmail(rawEmail);
  const code = String(rawCode || "").trim();
  if (!email || !/^\d{4}$/.test(code)) {
    throw httpError(400, "Saisissez le code à 4 chiffres reçu par e-mail");
  }

  const invalid = () => httpError(400, "Code incorrect ou expiré", "INVALID_RESET_CODE");
  const userRow = await findUserByEmail(email);
  if (!(await isAccountUsable(userRow))) throw invalid();

  const reset = await findActiveReset(userRow.id);
  if (isExpired(reset)) {
    throw httpError(400, "Code expiré. Demandez un nouveau code.", "RESET_CODE_EXPIRED");
  }
  if (Number(reset.attempts) >= MAX_CODE_ATTEMPTS) {
    throw httpError(429, "Trop de tentatives. Demandez un nouveau code.", "RESET_CODE_LOCKED");
  }

  if (!safeEqual(reset.code_hash, hashCode(userRow.id, code))) {
    await run("UPDATE password_resets SET attempts = attempts + 1 WHERE id = ?", [reset.id]);
    const remaining = MAX_CODE_ATTEMPTS - Number(reset.attempts) - 1;
    if (remaining <= 0) {
      throw httpError(429, "Trop de tentatives. Demandez un nouveau code.", "RESET_CODE_LOCKED");
    }
    throw httpError(
      400,
      `Code incorrect. ${remaining} tentative${remaining > 1 ? "s" : ""} restante${remaining > 1 ? "s" : ""}.`,
      "INVALID_RESET_CODE",
    );
  }

  return { resetToken: signResetToken(userRow, reset.id) };
}

async function loadResetFromToken(rawToken) {
  const invalid = () =>
    httpError(400, "Lien expiré ou invalide. Demandez un nouveau code.", "INVALID_RESET_TOKEN");
  let payload;
  try {
    payload = jwt.verify(String(rawToken || ""), config.jwtSecret, {
      algorithms: [config.jwtAlgorithm],
    });
  } catch {
    throw invalid();
  }
  if (payload.purpose !== RESET_PURPOSE || !payload.sub || !payload.rid) throw invalid();

  const reset = await one("SELECT * FROM password_resets WHERE id = ?", [Number(payload.rid)]);
  if (!reset || reset.used_at || isExpired(reset) || String(reset.user_id) !== payload.sub) {
    throw invalid();
  }
  const userRow = await one("SELECT * FROM users WHERE id = ?", [Number(payload.sub)]);
  if (
    !(await isAccountUsable(userRow)) ||
    Number(userRow.token_version || 0) !== Number(payload.tv || 0)
  ) {
    throw invalid();
  }
  return { reset, userRow };
}

/** Contrôle un jeton (lien e-mail) sans le consommer. */
export async function checkPasswordResetToken(rawToken) {
  const { userRow } = await loadResetFromToken(rawToken);
  return { email: userRow.email };
}

/** Enregistre le nouveau mot de passe ; toutes les sessions du compte sont révoquées. */
export async function resetPassword(
  { token, newPassword, confirmPassword },
  { ipAddress } = {},
) {
  const { reset, userRow } = await loadResetFromToken(token);

  if (!newPassword || !confirmPassword) {
    throw httpError(400, "Tous les champs sont requis");
  }
  if (String(newPassword) !== String(confirmPassword)) {
    throw httpError(400, "La confirmation ne correspond pas au nouveau mot de passe");
  }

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
      email: userRow.email,
    });
    if (weakness) throw httpError(400, weakness);
  } else if (String(newPassword).length < PASSWORD_MIN_LENGTH) {
    throw httpError(400, `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères`);
  }

  await run(
    `UPDATE users SET
       password_hash = ?,
       must_change_password = 0,
       token_version = COALESCE(token_version, 0) + 1,
       password_changed_at = CURRENT_TIMESTAMP,
       updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [bcrypt.hashSync(String(newPassword), 10), userRow.id],
  );
  await run("UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL", [
    new Date().toISOString(),
    userRow.id,
  ]);

  await logActivity({
    type: "password_reset",
    label: "Mot de passe réinitialisé (mot de passe oublié)",
    detail: userRow.email,
    actorId: userRow.id,
    actorName: userRow.full_name || userRow.username,
    ipAddress,
  });

  return { email: userRow.email, resetId: reset.id };
}
