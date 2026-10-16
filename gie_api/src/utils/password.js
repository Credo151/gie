import crypto from "crypto";

const PASSWORD_CHARS =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#";

/** Mot de passe temporaire lisible (sans caractères ambigus 0/O, 1/l). */
export function generateTemporaryPassword(length = 12) {
  const bytes = crypto.randomBytes(length);
  let password = "";

  for (let i = 0; i < length; i += 1) {
    password += PASSWORD_CHARS[bytes[i] % PASSWORD_CHARS.length];
  }

  return password;
}

export const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;

/**
 * Règles communes front / API. Renvoie le premier problème trouvé, ou null.
 */
export function checkPasswordStrength(password, { username, email } = {}) {
  const value = String(password || "");
  if (value.length < PASSWORD_MIN_LENGTH) {
    return `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères`;
  }
  if (value.length > PASSWORD_MAX_LENGTH) {
    return `Le mot de passe ne doit pas dépasser ${PASSWORD_MAX_LENGTH} caractères`;
  }
  if (!/[a-z]/.test(value)) return "Le mot de passe doit contenir une lettre minuscule";
  if (!/[A-Z]/.test(value)) return "Le mot de passe doit contenir une lettre majuscule";
  if (!/\d/.test(value)) return "Le mot de passe doit contenir un chiffre";
  if (!/[^A-Za-z0-9]/.test(value)) {
    return "Le mot de passe doit contenir un caractère spécial";
  }

  const lower = value.toLowerCase();
  const identifiers = [username, String(email || "").split("@")[0]]
    .map((s) => String(s || "").trim().toLowerCase())
    .filter((s) => s.length >= 3);
  if (identifiers.some((id) => lower.includes(id))) {
    return "Le mot de passe ne doit pas contenir votre identifiant";
  }
  return null;
}
