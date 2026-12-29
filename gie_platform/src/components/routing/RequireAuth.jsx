import { useEffect, useMemo, useSyncExternalStore } from "react";
import { Navigate } from "react-router-dom";
import authService from "../../services/authService";
import {
  employeeHasAdminAccess,
  getHomeRouteForUser,
  getUserPortal,
  mustChangePassword,
} from "../../utils/authRedirect";
import { CHANGE_PASSWORD } from "../../constants/routes";

const subscribe = (listener) => authService.subscribe(listener);
const getSnapshot = () => authService.getStoredUserRaw();

function parseUser(raw) {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Protège un portail : sans session, renvoie vers la page de connexion
 * (/login en local et en production, /connexxionn pour la démo en ligne). Un compte d'un autre
 * portail est renvoyé vers son propre accueil.
 *
 * @param {{ portal: "admin" | "company" | "employee", children: React.ReactNode }} props
 */
export default function RequireAuth({ portal, children }) {
  const raw = useSyncExternalStore(subscribe, getSnapshot);
  const user = useMemo(() => parseUser(raw), [raw]);

  useEffect(() => {
    // Session expirée ou révoquée côté serveur pendant que l'onglet était ouvert.
    const revalidate = () => {
      if (document.visibilityState === "visible") authService.refreshSession();
    };
    window.addEventListener("focus", revalidate);
    window.addEventListener("pageshow", revalidate);
    document.addEventListener("visibilitychange", revalidate);
    return () => {
      window.removeEventListener("focus", revalidate);
      window.removeEventListener("pageshow", revalidate);
      document.removeEventListener("visibilitychange", revalidate);
    };
  }, []);

  if (!user) {
    return <Navigate to={authService.getLoginPath()} replace />;
  }

  if (mustChangePassword(user)) {
    return <Navigate to={CHANGE_PASSWORD} replace />;
  }

  const userPortal = getUserPortal(user);
  if (!userPortal) {
    return <Navigate to={authService.getLoginPath()} replace />;
  }
  const employeeOnAdmin =
    portal === "company" && employeeHasAdminAccess(user);
  if (userPortal !== portal && !employeeOnAdmin) {
    return <Navigate to={getHomeRouteForUser(user)} replace />;
  }

  return children;
}
