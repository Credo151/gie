import jwt from "jsonwebtoken";
import { config } from "../config.js";

export const PASSWORD_SETUP_PURPOSE = "password_setup";

/**
 * Jeton one-shot pour définir le mot de passe depuis le lien e-mail
 * (sans passer par la page de connexion).
 */
export function createPasswordSetupToken({ id, email, tokenVersion = 0 }) {
  return jwt.sign(
    {
      purpose: PASSWORD_SETUP_PURPOSE,
      sub: String(id),
      email: String(email || "")
        .trim()
        .toLowerCase(),
      tv: Number(tokenVersion || 0),
    },
    config.jwtSecret,
    { algorithm: config.jwtAlgorithm, expiresIn: "7d" },
  );
}

export function verifyPasswordSetupToken(rawToken) {
  let payload;
  try {
    payload = jwt.verify(String(rawToken || ""), config.jwtSecret, {
      algorithms: [config.jwtAlgorithm],
    });
  } catch {
    const err = new Error("Lien expiré ou invalide. Demandez un nouvel e-mail d'accès.");
    err.status = 400;
    err.code = "INVALID_SETUP_TOKEN";
    throw err;
  }
  if (payload.purpose !== PASSWORD_SETUP_PURPOSE || !payload.sub) {
    const err = new Error("Lien invalide");
    err.status = 400;
    err.code = "INVALID_SETUP_TOKEN";
    throw err;
  }
  return payload;
}

/** URL publique : /definir-mot-de-passe?email=…&token=… */
export function buildSetPasswordUrl({ email, token }) {
  const base = config.appPublicUrl.replace(/\/$/, "");
  const params = new URLSearchParams();
  if (email) params.set("email", String(email).trim().toLowerCase());
  if (token) params.set("token", token);
  return `${base}/definir-mot-de-passe?${params.toString()}`;
}
