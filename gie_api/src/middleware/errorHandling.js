import crypto from "crypto";
import { config } from "../config.js";

export const GENERIC_SERVER_ERROR =
  "Une erreur interne est survenue. Veuillez réessayer plus tard.";

function logServerError(req, status, detail, errorId) {
  const stamp = new Date().toISOString();
  console.error(
    `[api][${stamp}][${errorId}] ${req.method} ${req.originalUrl} → ${status}`,
    detail,
  );
}

/**
 * Les routes renvoient souvent `err.message` tel quel. Pour toute réponse 5xx,
 * le détail part dans les logs serveur ; en production le client ne reçoit
 * qu'un message générique et une référence à communiquer au support.
 */
export function maskServerErrors(req, res, next) {
  const sendJson = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode < 500) return sendJson(body);

    const errorId = body?.errorId || crypto.randomBytes(4).toString("hex");
    if (!res.locals.serverErrorLogged) {
      logServerError(req, res.statusCode, body?.message ?? body, errorId);
    }
    if (!config.isProduction) {
      return sendJson(body && typeof body === "object" ? { ...body, errorId } : body);
    }
    return sendJson({ message: GENERIC_SERVER_ERROR, errorId });
  };
  next();
}

/** Dernier middleware : erreurs levées (JSON invalide, corps trop gros, bugs…). */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err?.type === "entity.too.large") {
    return res
      .status(413)
      .json({ message: "Requête trop volumineuse (fichier trop lourd ?)" });
  }
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Corps de requête JSON invalide" });
  }

  const status = Number(err?.status || err?.statusCode) || 500;
  if (status < 500) {
    return res.status(status).json({ message: err.message || "Requête invalide" });
  }

  const errorId = crypto.randomBytes(4).toString("hex");
  logServerError(req, status, err?.stack || err, errorId);
  res.locals.serverErrorLogged = true;
  return res
    .status(status)
    .json({ message: err?.message || GENERIC_SERVER_ERROR, errorId });
}
