import { AsyncLocalStorage } from "node:async_hooks";

/**
 * « Se connecter en tant que » : l'admin du groupe consulte le compte d'une
 * filiale en LECTURE SEULE. Le jeton porte la revendication `imp` (admin
 * d'origine) ; ce module expose ce contexte aux services profonds sans avoir
 * à propager `req` partout.
 */

/** Durée de vie d'une session de consultation (plus courte qu'une session normale). */
export const IMPERSONATION_EXPIRES_IN = "1h";
export const IMPERSONATION_MAX_AGE_MS = 60 * 60 * 1000;

export const IMPERSONATION_READ_ONLY = "IMPERSONATION_READ_ONLY";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// Seule écriture permise pendant la consultation : revenir à son propre compte.
const WRITE_ALLOWED_PATHS = new Set(["/api/auth/impersonate/stop"]);

const storage = new AsyncLocalStorage();

/** Exécute `callback` (la suite de la requête) dans le contexte de consultation. */
export function runInImpersonation(imp, callback) {
  return storage.run({ imp }, callback);
}

/** true quand la requête courante appartient à une session « connecté en tant que ». */
export function isImpersonationSession() {
  return Boolean(storage.getStore()?.imp);
}

/** Une session de consultation ne peut rien modifier (hors retour au compte d'origine). */
export function isWriteBlockedForImpersonation(method, path) {
  if (SAFE_METHODS.has(String(method || "").toUpperCase())) return false;
  return !WRITE_ALLOWED_PATHS.has(path);
}
