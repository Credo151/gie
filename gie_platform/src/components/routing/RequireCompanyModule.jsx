import React, { useEffect } from "react";
import { Navigate, useLocation } from "react-router-dom";
import authService from "../../services/authService";
import {
  SIDEBAR_MODULE_KEY,
  getCompanyDefaultPath,
  getModuleKeyForPathname,
  isRouteModuleEnabled,
} from "../../constants/sidebarModules";
import { NAVIGATION_MODULES } from "../../constants/navigationConfig";
import { isEmployee } from "../../utils/authRedirect";
import { EMPLOYEE_BASE } from "../../constants/routes";

function employeeAdminHome(modules) {
  const match = NAVIGATION_MODULES.find((mod) => {
    const key = SIDEBAR_MODULE_KEY[mod.id];
    return key && modules.includes(key);
  });
  return match?.basePath || EMPLOYEE_BASE;
}

/**
 * Bloque l’accès aux routes des modules non activés pour l’entreprise.
 * Redirige vers l’accueil autorisé (souvent RH en déploiement RH-only).
 */
export default function RequireCompanyModule({ children }) {
  const location = useLocation();
  const user = authService.getUser();
  const modules = authService.getEnabledModules();
  const employee = isEmployee(user);
  const moduleKey = getModuleKeyForPathname(location.pathname);
  const allowed = employee
    ? Boolean(moduleKey) && modules.includes(moduleKey)
    : isRouteModuleEnabled(location.pathname, modules);
  const fallback = employee ? employeeAdminHome(modules) : getCompanyDefaultPath(modules);

  useEffect(() => {
    if (!allowed) {
      console.info(
        `[modules] Accès refusé à ${location.pathname} — modules actifs:`,
        modules,
      );
    }
  }, [allowed, location.pathname, modules]);

  if (!allowed) {
    return <Navigate to={fallback} replace state={{ moduleBlocked: location.pathname }} />;
  }

  return children;
}
