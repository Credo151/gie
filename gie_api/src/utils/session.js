import { config } from "../config.js";

const { sessionCookie } = config;

export const CSRF_HEADER = "x-requested-with";

function cookieOptions() {
  return {
    httpOnly: true,
    secure: sessionCookie.secure || sessionCookie.sameSite === "none",
    sameSite: sessionCookie.sameSite,
    path: "/api",
    ...(sessionCookie.domain ? { domain: sessionCookie.domain } : {}),
  };
}

export function setSessionCookie(res, token, maxAgeMs = sessionCookie.maxAgeMs) {
  res.cookie(sessionCookie.name, token, {
    ...cookieOptions(),
    maxAge: maxAgeMs,
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(sessionCookie.name, cookieOptions());
}

function readCookie(req, name) {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** Jeton de session : cookie HttpOnly (navigateur) ou en-tête Bearer (outils). */
export function readSessionToken(req) {
  const header = req.headers.authorization || "";
  if (header.startsWith("Bearer ")) {
    return { token: header.slice(7), fromCookie: false };
  }
  const token = readCookie(req, sessionCookie.name);
  return token ? { token, fromCookie: true } : { token: null, fromCookie: false };
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Anti-CSRF : une requête qui modifie des données avec le cookie de session doit
 * porter l'en-tête X-Requested-With. Un site tiers ne peut pas l'ajouter
 * (préflight CORS refusé pour les origines non autorisées).
 */
export function requireCsrfHeader(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const { fromCookie } = readSessionToken(req);
  if (!fromCookie) return next();
  if (req.get(CSRF_HEADER)) return next();
  return res.status(403).json({ message: "Requête refusée (protection CSRF)" });
}
