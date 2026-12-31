import {
  ACCESS_NONE,
  ACCESS_READ,
  ACCESS_WRITE,
  COMPANY_USER_ROLE,
  EMPLOYEE_ROLE,
} from "../constants/platformRoles";
import { isReadOnlySession } from "../constants/companyTypes";

const WRITE_ACTIONS = new Set(["creer", "modifier", "supprimer", "gerer", "valider", "rejeter"]);

function usesGrantedAccess(user) {
  return user?.role === COMPANY_USER_ROLE || user?.role === EMPLOYEE_ROLE;
}

/**
 * Droit d'un sous-module. L'administrateur passe.
 * Un rôle sans droits détaillés retombe sur le niveau du module.
 */
export function canCompanyGrant(user, grantKey, action = "consulter") {
  if (!user || !grantKey) return false;
  if (isReadOnlySession(user) && WRITE_ACTIONS.has(action)) return false;
  if (!usesGrantedAccess(user)) return true;

  const grants = user.companyGrants && typeof user.companyGrants === "object"
    ? user.companyGrants
    : null;
  const detailles = grants && Object.keys(grants).length > 0;
  if (detailles) {
    const actions = Array.isArray(grants[grantKey]) ? grants[grantKey] : [];
    if (action === "consulter") return actions.includes("consulter") || actions.length > 0;
    return actions.includes(action);
  }

  const moduleKey = String(grantKey).split(".")[0];
  const level = user.companyPermissions?.[moduleKey] || ACCESS_NONE;
  if (WRITE_ACTIONS.has(action)) return level === ACCESS_WRITE;
  return level === ACCESS_READ || level === ACCESS_WRITE;
}

export function canWriteGrant(user, grantKey) {
  return (
    canCompanyGrant(user, grantKey, "creer")
    || canCompanyGrant(user, grantKey, "modifier")
    || canCompanyGrant(user, grantKey, "supprimer")
    || canCompanyGrant(user, grantKey, "gerer")
  );
}

export function firstAdministrationsPath(user) {
  const pages = [
    ["administrations.gestion-contrats", "/admin/administrations/gestion-contrats"],
    ["administrations.agendas-rendez-vous", "/admin/administrations/agendas-rendez-vous"],
    ["administrations.documents-internes", "/admin/administrations/documents-internes"],
  ];
  const match = pages.find(([grant]) => canCompanyGrant(user, grant, "consulter"));
  return match?.[1] || "/admin";
}
