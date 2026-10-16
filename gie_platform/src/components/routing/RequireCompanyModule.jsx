import React, { useEffect } from "react";
import { Navigate, useLocation } from "react-router-dom";
import authService from "../../services/authService";
import {
  getCompanyDefaultPath,
  isRouteModuleEnabled,
} from "../../constants/sidebarModules";

/**
 * Bloque l’accès aux routes des modules non activés pour l’entreprise.
 * Redirige vers l’accueil autorisé (souvent RH en déploiement RH-only).
 */
export default function RequireCompanyModule({ children }) {
  const location = useLocation();
  const modules = authService.getEnabledModules();
  const allowed = isRouteModuleEnabled(location.pathname, modules);
  const fallback = getCompanyDefaultPath(modules);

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
