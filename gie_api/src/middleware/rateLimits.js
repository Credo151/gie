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

/** Échecs par couple IP + identifiant (brute-force ciblé sur un compte). */
export const loginAccountLimiter = rateLimit({
  windowMs: config.loginRateLimit.windowMs,
  limit: config.loginRateLimit.max,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${normalizedLogin(req)}`,
  message: TOO_MANY_LOGIN_MESSAGE,
});

/** Échecs par IP, tous identifiants confondus (password spraying). */
export const loginIpLimiter = rateLimit({
  windowMs: config.loginRateLimit.windowMs,
  limit: config.loginRateLimit.max * 5,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: TOO_MANY_LOGIN_MESSAGE,
});

/** Échecs de changement de mot de passe (mot de passe actuel erroné), par compte. */
export const passwordChangeLimiter = rateLimit({
  windowMs: config.loginRateLimit.windowMs,
  limit: 5,
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => !res.locals.wrongCurrentPassword,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => `pwd|${req.user?.sub || ipKeyGenerator(req.ip)}`,
  message: {
    message: "Trop de tentatives. Réessayez dans quelques minutes.",
  },
});

/** Formulaires publics (inscription / demande de démo). */
export const publicFormLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    message: "Trop de demandes envoyées. Réessayez plus tard.",
  },
});

/** Plafond global par IP sur toute l'API. */
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Trop de requêtes. Réessayez dans un instant." },
});
