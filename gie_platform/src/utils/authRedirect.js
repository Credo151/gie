import {
  CHANGE_PASSWORD,
  DASHBOARD,
  DASHBOARD_SUPER_ADMIN,
  EMPLOYEE_BASE,
} from "../constants/routes";
import {
  ACCESS_NONE,
  COMPANY_ADMIN_ROLE,
  COMPANY_ADMIN_ROLES,
  COMPANY_STAFF_ROLES,
  EMPLOYEE_ROLE,
  LEGACY_ADMIN_ROLE,
  PLATFORM_FULL_ACCESS_ROLES,
  PLATFORM_STAFF_ROLES,
  RH_MANAGER_ROLE,
  SUPER_ADMIN_ROLE,
} from "../constants/platformRoles";
import { getCompanyDefaultPath, resolveUserModules } from "../constants/sidebarModules";

export {
  SUPER_ADMIN_ROLE,
  COMPANY_ADMIN_ROLE,
  RH_MANAGER_ROLE,
  EMPLOYEE_ROLE,
  LEGACY_ADMIN_ROLE,
  PLATFORM_STAFF_ROLES,
  PLATFORM_FULL_ACCESS_ROLES,
  SUPER_ADMIN_ROLES,
  COMPANY_STAFF_ROLES,
  COMPANY_ADMIN_ROLES,
} from "../constants/platformRoles";

export function isEmployee(user) {
  return user?.role === EMPLOYEE_ROLE;
}

export function isPlatformStaff(user) {
  return user?.role && PLATFORM_STAFF_ROLES.includes(user.role);
}

/** @deprecated préférer isPlatformStaff — inclut finance, support, ops. */
export function isSuperAdmin(user) {
  return isPlatformStaff(user);
}

/** Accès complet plateforme (PDG + Support / IT). */
export function isStrictSuperAdmin(user) {
  return user?.role && PLATFORM_FULL_ACCESS_ROLES.includes(user.role);
}

export function isCompanyStaff(user) {
  return user?.role && COMPANY_STAFF_ROLES.includes(user.role);
}

export function isCompanyAdmin(user) {
  return Boolean(
    (user?.role && COMPANY_ADMIN_ROLES.includes(user.role)) ||
      user?.appointment?.kind === "secondary_admin",
  );
}

/** @deprecated utiliser isCompanyStaff */
export function isAdminUser(user) {
  return isCompanyStaff(user);
}

/** Mot de passe temporaire pas encore remplacé. */
export function mustChangePassword(user) {
  return Boolean(user?.mustChangePassword);
}

/** Route d'accueil après connexion selon le rôle. */
export function getHomeRouteForUser(user) {
  if (mustChangePassword(user)) return CHANGE_PASSWORD;
  if (isEmployee(user)) return EMPLOYEE_BASE;
  if (isPlatformStaff(user)) return DASHBOARD_SUPER_ADMIN;
  if (isCompanyStaff(user)) {
    return getCompanyDefaultPath(resolveUserModules(user));
  }
  return DASHBOARD;
}

/** Au moins un module d'administration a été accordé à ce compte employé. */
export function employeeHasAdminAccess(user) {
  if (!isEmployee(user)) return false;
  return Object.values(user.companyPermissions || {}).some(
    (level) => level && level !== ACCESS_NONE,
  );
}

/** Guard layout entreprise — staff, ou employé à qui l'admin a ouvert des modules. */
export function canAccessCompanyPortal(user) {
  if (employeeHasAdminAccess(user)) return true;
  return isCompanyStaff(user) && !isPlatformStaff(user);
}

/** Guard portail administration GIE (tout le staff plateforme). */
export function canAccessSuperAdminPortal(user) {
  return isPlatformStaff(user);
}

/** Portail du compte : "admin" | "company" | "employee", null si rôle inconnu. */
export function getUserPortal(user) {
  if (isEmployee(user)) return "employee";
  if (canAccessSuperAdminPortal(user)) return "admin";
  if (canAccessCompanyPortal(user)) return "company";
  return null;
}
