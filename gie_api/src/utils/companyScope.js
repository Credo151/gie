import { SUPER_ADMIN_ROLES, COMPANY_ADMIN_ROLES } from "../constants/roles.js";
import { HOLDING, MOTHER } from "../constants/companyTypes.js";
import {
  getCompanyRecord,
  isGroupOperatorCompany,
  isHoldingCompany,
  isSubsidiaryOf,
} from "../services/companiesService.js";

export function isSuperAdmin(user) {
  return user?.role && SUPER_ADMIN_ROLES.includes(user.role);
}

export function isCompanyAdmin(user) {
  return user?.role && COMPANY_ADMIN_ROLES.includes(user.role);
}

/** Admin du siège : administrateur principal ou admin secondaire du holding. */
export async function isSiegeAdmin(user) {
  if (!user?.companyId) return false;
  const { isSecondaryAdmin } = await import("../services/groupAppointmentService.js");
  if (await isSecondaryAdmin(user)) return true;
  if (!isCompanyAdmin(user)) return false;
  if (user.companyType === HOLDING) return true;
  const company = await getCompanyRecord(user.companyId);
  return company?.company_type === HOLDING;
}

/**
 * Admin de siège ou d'entreprise mère (vue groupe / création d'entités).
 */
export async function isHoldingAdmin(user) {
  if (!user?.companyId) return false;
  const { isSecondaryAdmin } = await import("../services/groupAppointmentService.js");
  if (await isSecondaryAdmin(user)) return true;
  if (!isCompanyAdmin(user)) return false;
  if (user.companyType === HOLDING || user.companyType === MOTHER) return true;
  return isGroupOperatorCompany(user.companyId);
}

/** Vérifie si l'utilisateur peut accéder aux données d'une entreprise cible. */
export async function canAccessCompany(user, targetCompanyId) {
  if (!user || !targetCompanyId) return false;
  const targetId = Number(targetCompanyId);

  if (isSuperAdmin(user)) return true;

  const userCompanyId = Number(user.companyId);
  if (userCompanyId === targetId) return true;

  if (await isHoldingAdmin(user)) {
    return isSubsidiaryOf(userCompanyId, targetId);
  }

  const { canAccessAppointedCompany } = await import("../services/groupAppointmentService.js");
  return canAccessAppointedCompany(user, targetId);
}

/**
 * Identifiant entreprise pour les requêtes scopées.
 * Un `x-company-id` / `?companyId` non autorisé → 403 (pas de fallback silencieux
 * vers le siège, qui pourrait lier Quitus ou lire RH sur la mauvaise company).
 */
export async function resolveCompanyId(req) {
  const user = req.user;
  if (!user) return null;

  const fromContext =
    req.query?.companyId ?? req.headers["x-company-id"] ?? null;

  if (isSuperAdmin(user)) {
    if (fromContext != null && fromContext !== "") {
      return Number(fromContext);
    }
    return null;
  }

  const userCompanyId =
    user.companyId != null ? Number(user.companyId) : null;
  if (!userCompanyId) return null;

  if (fromContext != null && fromContext !== "") {
    const targetId = Number(fromContext);
    if (Number.isNaN(targetId)) {
      const err = new Error("Identifiant d'entreprise invalide");
      err.status = 400;
      throw err;
    }
    if (await canAccessCompany(user, targetId)) {
      return targetId;
    }
    const err = new Error(
      "Accès refusé à cette entreprise (scope x-company-id / companyId)",
    );
    err.status = 403;
    throw err;
  }

  return userCompanyId;
}

export async function requireResolvedCompanyId(req) {
  const companyId = await resolveCompanyId(req);
  if (!companyId || Number.isNaN(companyId)) {
    const err = new Error("Entreprise non identifiée");
    err.status = 400;
    throw err;
  }
  return companyId;
}

/**
 * Écriture de la fiche : l'entreprise elle-même, l'admin du siège, ou un
 * directeur nommé sur cette entreprise. Une mère consulte une filiale sans
 * pouvoir la modifier.
 */
export async function assertCanWriteCompanySettings(user, companyId) {
  const userCompanyId = Number(user?.companyId);
  const targetId = Number(companyId);
  if (userCompanyId && userCompanyId === targetId) return;
  if (await isSiegeAdmin(user)) return;
  const { getAppointmentByUserId, canAccessAppointedCompany } = await import(
    "../services/groupAppointmentService.js"
  );
  const appointment = await getAppointmentByUserId(user?.sub || user?.id);
  if (appointment && (await canAccessAppointedCompany(user, targetId))) return;
  const err = new Error(
    "Seul l'administrateur du siège peut modifier la fiche d'une autre entreprise.",
  );
  err.status = 403;
  throw err;
}

export async function enrichUserWithCompanyType(userRow) {
  if (!userRow?.company_id) {
    return {
      ...userRow,
      company_type: null,
      parent_id: null,
      company_name: null,
      parent_name: null,
    };
  }
  const record = await getCompanyRecord(userRow.company_id);
  let parentName = null;
  if (record?.parent_id) {
    const parent = await getCompanyRecord(record.parent_id);
    parentName = parent?.name ?? null;
  }
  return {
    ...userRow,
    company_type: record?.company_type ?? null,
    parent_id: record?.parent_id ?? null,
    company_name: record?.name ?? null,
    parent_name: parentName,
  };
}
