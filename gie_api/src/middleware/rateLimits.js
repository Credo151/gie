import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import { config } from "../config.js";

const TOO_MANY_LOGIN_MESSAGE = {
  message:
    "Trop de tentatives de connexion. Réessayez dans quelques minutes.",
};

function normalizedLogin(req) {
  return String(req.body?.username || req.body?.email || "")
    .trim()
    .toLowerCase();
}

/** En local / hors prod : limites beaucoup plus souples (HMR, retries, démo). */
const isDev = !config.isProduction;

const loginMax = isDev
  ? Number(process.env.LOGIN_RATE_LIMIT_MAX) || 50
  : Number(process.env.LOGIN_RATE_LIMIT_MAX) || config.loginRateLimit.max || 3;

const apiMax = isDev
  ? Number(process.env.API_RATE_LIMIT_MAX) || 10000
  : Number(process.env.API_RATE_LIMIT_MAX) || 2000;

/** Échecs par couple IP + identifiant (brute-force ciblé sur un compte). */
export const loginAccountLimiter = rateLimit({
  windowMs: config.loginRateLimit.windowMs,
  limit: loginMax,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${normalizedLogin(req)}`,
  message: TOO_MANY_LOGIN_MESSAGE,
});

/** Échecs par IP, tous identifiants confondus (password spraying). */
export const loginIpLimiter = rateLimit({
  windowMs: config.loginRateLimit.windowMs,
  limit: loginMax * 5,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: TOO_MANY_LOGIN_MESSAGE,
});

/** Échecs de changement de mot de passe (mot de passe actuel erroné), par compte. */
export const passwordChangeLimiter = rateLimit({
  windowMs: config.loginRateLimit.windowMs,
  limit: isDev ? 30 : 5,
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => !res.locals.wrongCurrentPassword,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => `pwd|${req.user?.sub || ipKeyGenerator(req.ip)}`,
  message: {
    message: "Trop de tentatives. Réessayez dans quelques minutes.",
  },
});

/** Mot de passe oublié (demande de code, vérification, nouveau mot de passe), par IP. */
export const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isDev ? 100 : 15,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    message: "Trop de tentatives. Réessayez dans quelques minutes.",
  },
});

/** Formulaires publics (inscription / demande de démo). */
export const publicFormLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: isDev ? 100 : 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    message: "Trop de demandes envoyées. Réessayez plus tard.",
  },
});

function skipGlobalApiLimit(req) {
  const path = String(req.originalUrl || req.url || "").split("?")[0];
  // Santé + auth : ne doivent pas être bloqués par le plafond global (sinon
  // la page de connexion affiche « Trop de requêtes » après du trafic HMR).
  if (path === "/api/health" || path === "/api/auth/login" || path === "/api/auth/login-email") {
    return true;
  }
  if (path.startsWith("/api/auth/")) return isDev;
  return false;
}

/** Plafond global par IP sur toute l'API (désactivé hors production). */
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: apiMax,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: (req) => isDev || skipGlobalApiLimit(req),
  message: { message: "Trop de requêtes. Réessayez dans un instant." },
});
