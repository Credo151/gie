import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { one } from "../db/client.js";
import {
  ACCESS_NONE,
  ACCESS_READ,
  ACCESS_WRITE,
  COMPANY_ACTION_KEYS,
  COMPANY_STAFF_ROLES,
  COMPANY_USER,
  EMPLOYEE,
  PLATFORM_FULL_ACCESS_ROLES,
  PLATFORM_STAFF_ROLES,
  isQuitusDependentModule,
} from "../constants/roles.js";
import {
  companyHasQuitus,
  isModuleEnabled,
} from "../services/companiesService.js";
import { getCompanyUserAccess } from "../services/companyTeamService.js";
import {
  getEmployeeAdminAccess,
  hasEmployeeAdminAccess,
} from "../services/employeeAccessService.js";
import { requireResolvedCompanyId } from "../utils/companyScope.js";
import {
  IMPERSONATION_READ_ONLY,
  isWriteBlockedForImpersonation,
  runInImpersonation,
} from "../utils/impersonation.js";
import { readSessionToken } from "../utils/session.js";

export const PASSWORD_CHANGE_REQUIRED = "PASSWORD_CHANGE_REQUIRED";

// Seules routes accessibles tant que le mot de passe temporaire n'est pas changé.
const PASSWORD_CHANGE_ALLOWED_PATHS = new Set([
  "/api/auth/me",
  "/api/auth/change-password",
  "/api/auth/logout",
]);

function requestPath(req) {
  return String(req.originalUrl || "").split("?")[0].replace(/\/+$/, "");
}

export async function authenticate(req, res, next) {
  const { token } = readSessionToken(req);

  if (!token) {
    return res.status(401).json({ message: "Authentification requise" });
  }

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, {
      algorithms: [config.jwtAlgorithm],
    });
  } catch {
    return res.status(401).json({ message: "Session invalide ou expirée" });
  }

  // Révocation : compte supprimé / désactivé, entreprise supprimée, ou mot de passe changé.
  const account = await one(
    `SELECT u.status, u.token_version, u.must_change_password, u.company_id, u.role,
            c.deleted_at AS company_deleted
     FROM users u
     LEFT JOIN companies c ON c.id = u.company_id
     WHERE u.id = ?`,
    [Number(payload.sub)],
  );
  if (!account) {
    return res.status(401).json({ message: "Session invalide ou expirée" });
  }
  const companyGone =
    account.company_id &&
    account.company_deleted &&
    !PLATFORM_STAFF_ROLES.includes(account.role);
  if (companyGone) {
    return res.status(401).json({
      message: "Compte introuvable",
      code: "ACCOUNT_NOT_FOUND",
    });
  }
  if (
    (account.status || "active") === "disabled" ||
    Number(account.token_version || 0) !== Number(payload.tv || 0)
  ) {
    return res.status(401).json({ message: "Session invalide ou expirée" });
  }

  const imp = payload.imp && typeof payload.imp === "object" ? payload.imp : null;

  if (imp) {
    // « Connecté en tant que » : la session meurt dès que l'admin d'origine est
    // désactivé ou que ses sessions sont révoquées (mot de passe changé…).
    const origin = await one(
      "SELECT status, token_version FROM users WHERE id = ?",
      [Number(imp.by)],
    );
    if (
      !origin ||
      (origin.status || "active") === "disabled" ||
      Number(origin.token_version || 0) !== Number(imp.tv || 0)
    ) {
      return res.status(401).json({ message: "Session invalide ou expirée" });
    }
    // Lecture seule, garantie côté serveur quel que soit l'état de l'interface.
    if (isWriteBlockedForImpersonation(req.method, requestPath(req))) {
      return res.status(403).json({
        code: IMPERSONATION_READ_ONLY,
        message:
          "Vous consultez ce compte en lecture seule : aucune modification n'est possible.",
      });
    }
  }

  // Le mot de passe temporaire du compte consulté ne concerne pas l'admin du groupe.
  req.user = {
    ...payload,
    mustChangePassword: imp ? false : Boolean(account.must_change_password),
  };

  if (req.user.mustChangePassword && !PASSWORD_CHANGE_ALLOWED_PATHS.has(requestPath(req))) {
    return res.status(403).json({
      code: PASSWORD_CHANGE_REQUIRED,
      message: "Vous devez changer votre mot de passe avant de continuer",
    });
  }
  return imp ? runInImpersonation(imp, () => next()) : next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (req.user && roles.includes(req.user.role)) return next();
    // Un employé autorisé sur l'administration agit comme un gestionnaire,
    // uniquement pour les routes déjà ouvertes à ce rôle.
    if (
      req.user?.role === EMPLOYEE &&
      req.employeeAdminAccess &&
      roles.includes(COMPANY_USER)
    ) {
      return next();
    }
    return res.status(403).json({ message: "Accès refusé" });
  };
}

/** Accès au portail / API admin — tout le staff plateforme. */
export function requirePlatformStaff(req, res, next) {
  if (!req.user || !PLATFORM_STAFF_ROLES.includes(req.user.role)) {
    return res.status(403).json({ message: "Accès administration GIE requis" });
  }
  return next();
}

/** Actions critiques (création users, suppressions…) — PDG + Support / IT. */
export function requireSuperAdmin(req, res, next) {
  if (!req.user || !PLATFORM_FULL_ACCESS_ROLES.includes(req.user.role)) {
    return res
      .status(403)
      .json({ message: "Action réservée au super-admin ou Support / IT" });
  }
  return next();
}

export async function requireCompanyStaff(req, res, next) {
  if (!req.user) {
    return res.status(403).json({ message: "Accès entreprise requis" });
  }
  if (!req.user.companyId) {
    return res.status(403).json({ message: "Entreprise non associée au compte" });
  }
  if (COMPANY_STAFF_ROLES.includes(req.user.role)) return next();
  if (req.user.role === EMPLOYEE) {
    try {
      const access = await getEmployeeAdminAccess(req.user.sub);
      if (hasEmployeeAdminAccess(access)) {
        req.employeeAdminAccess = access;
        return next();
      }
    } catch (err) {
      return res.status(err.status || 500).json({
        message: err.message || "Accès entreprise requis",
      });
    }
  }
  return res.status(403).json({ message: "Accès entreprise requis" });
}

function isRestrictedCompanyActor(user) {
  return user?.role === COMPANY_USER || user?.role === EMPLOYEE;
}

async function restrictedAccess(req) {
  if (req.user.role === EMPLOYEE) {
    return req.employeeAdminAccess || getEmployeeAdminAccess(req.user.sub);
  }
  return getCompanyUserAccess(req.user.sub);
}

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Droits d'un gestionnaire (COMPANY_USER) sur un module : lecture pour GET,
 * « Modification » pour le reste. Les autres rôles passent sans restriction.
 * @param {string} moduleKey — clé de COMPANY_PERMISSION_KEYS
 * @param {{ openRead?: boolean }} [options] — openRead : lecture permise à tout le staff
 */
function moduleAllows(level, needWrite) {
  return level === ACCESS_WRITE || (!needWrite && level === ACCESS_READ);
}

/** Actions RH permises : toutes pour l'admin et le responsable RH, selon le rôle ou les droits accordés sinon. */
export async function companyActionsFor(user) {
  if (user?.role === EMPLOYEE) {
    return (await getEmployeeAdminAccess(user.sub)).actions;
  }
  if (user?.role !== COMPANY_USER) {
    return Object.fromEntries(COMPANY_ACTION_KEYS.map((key) => [key, true]));
  }
  return (await getCompanyUserAccess(user.sub)).actions;
}

export function requireCompanyAction(actionKey) {
  return async (req, res, next) => {
    const actions = await companyActionsFor(req.user);
    if (actions[actionKey]) return next();
    return res.status(403).json({ message: "Votre rôle ne permet pas cette action" });
  };
}

export function requireModuleAccess(moduleKey, { openRead = false } = {}) {
  return requireAnyModuleAccess([moduleKey], { openRead });
}

const ACTIONS_ECRITURE = new Set(["creer", "modifier", "supprimer", "gerer", "valider", "rejeter"]);

/**
 * Droit précis d'un sous-module (ex. administrations.gestion-contrats / creer).
 * Un rôle sans droits détaillés retombe sur le niveau du module.
 * L'administrateur d'entreprise passe sans filtre.
 */
export function requireGrant(grantKey, action) {
  const moduleKey = String(grantKey || "").split(".")[0];
  return async (req, res, next) => {
    if (!isRestrictedCompanyActor(req.user)) return next();
    const access = await restrictedAccess(req);
    const grants = access.grants && typeof access.grants === "object" ? access.grants : null;
    const detailles = grants && Object.keys(grants).length > 0;
    let allowed = false;
    if (detailles) {
      const actions = Array.isArray(grants[grantKey]) ? grants[grantKey] : [];
      allowed =
        action === "consulter"
          ? actions.includes("consulter") || actions.length > 0
          : actions.includes(action);
    } else {
      const level = access.permissions?.[moduleKey] || ACCESS_NONE;
      allowed = ACTIONS_ECRITURE.has(action)
        ? level === ACCESS_WRITE
        : level === ACCESS_READ || level === ACCESS_WRITE;
    }
    if (allowed) return next();
    return res.status(403).json({
      message: ACTIONS_ECRITURE.has(action)
        ? "Votre rôle ne permet pas cette action"
        : "Votre rôle ne donne pas accès à cette page",
    });
  };
}

/** Consulter en lecture ; créer, modifier ou supprimer selon la méthode. */
export function requireGrantFromMethod(grantKey) {
  return (req, res, next) => {
    let action = "modifier";
    if (READ_METHODS.has(req.method)) action = "consulter";
    else if (req.method === "DELETE") action = "supprimer";
    else if (req.method === "POST" && /\/new\/?$/.test(requestPath(req))) action = "creer";
    else if (req.method === "POST" && !/\/(move|deplacer|archiver)(\/|$)/.test(requestPath(req))) {
      action = "creer";
    }
    return requireGrant(grantKey, action)(req, res, next);
  };
}

/** Lecture ou écriture si le gestionnaire a le droit sur au moins un des modules. */
export function requireAnyModuleAccess(moduleKeys, { openRead = false } = {}) {
  const keys = Array.isArray(moduleKeys) ? moduleKeys : [moduleKeys];
  return async (req, res, next) => {
    if (!isRestrictedCompanyActor(req.user)) return next();
    const needWrite = !READ_METHODS.has(req.method);
    if (!needWrite && openRead && req.user?.role !== EMPLOYEE) return next();

    const access = await restrictedAccess(req);
    const allowed = keys.some((key) =>
      moduleAllows(access.permissions[key] || ACCESS_NONE, needWrite),
    );
    if (allowed) return next();
    return res.status(403).json({
      message: needWrite
        ? "Votre rôle ne permet pas de modifier ce module"
        : "Votre rôle ne donne pas accès à ce module",
    });
  };
}

/**
 * Vérifie que le module est activé pour l'entreprise (et l'offre Quitus
 * si le module en dépend). Les rôles plateforme passent sans filtre.
 */
export function requireEnabledCompanyModule(moduleKey) {
  return async (req, res, next) => {
    if (req.user && PLATFORM_STAFF_ROLES.includes(req.user.role)) return next();
    try {
      const companyId = await requireResolvedCompanyId(req);
      if (isQuitusDependentModule(moduleKey) && !(await companyHasQuitus(companyId))) {
        return res.status(403).json({
          message: "Module réservé à l'offre GIE + Quitus",
        });
      }
      if (!(await isModuleEnabled(companyId, moduleKey))) {
        return res.status(403).json({
          message: "Module non activé pour cette entreprise",
        });
      }
      return next();
    } catch (err) {
      return res.status(err.status || 403).json({
        message: err.message || "Accès module refusé",
      });
    }
  };
}

/** Entreprise avec offre Quitus obligatoire (sauf staff plateforme). */
export function requireCompanyQuitusOffer(req, res, next) {
  if (req.user && PLATFORM_STAFF_ROLES.includes(req.user.role)) return next();
  return (async () => {
    try {
      const companyId = await requireResolvedCompanyId(req);
      if (!(await companyHasQuitus(companyId))) {
        return res.status(403).json({
          message: "Offre GIE + Quitus requise",
        });
      }
      return next();
    } catch (err) {
      return res.status(err.status || 403).json({
        message: err.message || "Accès Quitus refusé",
      });
    }
  })();
}

export function requireEmployee(req, res, next) {
  if (!req.user || req.user.role !== EMPLOYEE) {
    return res.status(403).json({ message: "Accès réservé au portail employé" });
  }
  if (!req.user.companyId) {
    return res.status(403).json({ message: "Entreprise non associée au compte" });
  }
  if (req.user.employeeId == null) {
    return res.status(403).json({ message: "Fiche employé non liée au compte" });
  }
  return next();
}

export function isEmployeeRole(user) {
  return user?.role === EMPLOYEE;
}
