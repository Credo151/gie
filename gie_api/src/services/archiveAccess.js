import { COMPANY_ADMIN_ROLES, COMPANY_USER } from "../constants/roles.js";
import { canAccessCompany } from "../utils/companyScope.js";
import { getCompanyUserAccess } from "./companyTeamService.js";

function nomRole(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Rôle d'entreprise dont le nom désigne l'équipe technique. */
export function estEquipeTechnique(roleName) {
  const nom = nomRole(roleName);
  return nom === "it" || nom.includes("technique");
}

/**
 * Admin de l'entreprise, admin du groupe (siège ou mère) sur une entité
 * du groupe, ou gestionnaire dont le rôle d'entreprise est l'équipe technique.
 */
export async function peutGererArchives(user, companyId) {
  if (!user || !companyId) return false;
  if (COMPANY_ADMIN_ROLES.includes(user.role)) {
    return canAccessCompany(user, companyId);
  }
  if (user.role !== COMPANY_USER) return false;
  if (Number(user.companyId) !== Number(companyId)) return false;
  const access = await getCompanyUserAccess(user.sub);
  return estEquipeTechnique(access.roleName);
}
