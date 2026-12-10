import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { PLATFORM_STAFF_ROLES } from "../constants/roles.js";
import { getPlatformSettings } from "../services/adminPlatformService.js";
import { readSessionToken } from "../utils/session.js";

const ALWAYS_ALLOWED_PREFIXES = [
  "/api/health",
  "/api/auth",
  "/api/docs",
  "/api/openapi.json",
  "/api/permissions/matrix",
  "/api/admin/platform",
  "/api/demo",
  "/api/internal/",
  "/api/public/paiement",
  "/api/public/platform-status",
];

function isAlwaysAllowed(path) {
  return ALWAYS_ALLOWED_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(prefix),
  );
}

function roleFromRequest(req) {
  if (req.user?.role) return req.user.role;
  const { token } = readSessionToken(req);
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret, {
      algorithms: [config.jwtAlgorithm],
    });
    return payload?.role || null;
  } catch {
    return null;
  }
}

/**
 * Bloque l'API clients / employés lorsque le mode maintenance est actif.
 * Le staff plateforme et les routes d'auth / statut public restent accessibles.
 */
export async function enforcePlatformMaintenance(req, res, next) {
  try {
    const path = String(req.originalUrl || "").split("?")[0];
    if (isAlwaysAllowed(path)) return next();

    const settings = await getPlatformSettings();
    if (!settings?.extras?.maintenanceMode) return next();

    const role = roleFromRequest(req);
    if (role && PLATFORM_STAFF_ROLES.includes(role)) return next();

    return res.status(503).json({
      code: "MAINTENANCE",
      message:
        settings.extras.maintenanceMessage ||
        "La plateforme est temporairement en maintenance.",
    });
  } catch (err) {
    return next(err);
  }
}
