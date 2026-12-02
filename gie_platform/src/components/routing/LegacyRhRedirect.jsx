import { Navigate, useLocation } from "react-router-dom";
import { RH_BASE } from "../../constants/routes";

/** Redirige /ressources-humaines/* vers /admin/rh/* en conservant le sous-chemin. */
export default function LegacyRhRedirect() {
  const location = useLocation();
  const target = location.pathname.replace(
    /^\/ressources-humaines/,
    RH_BASE,
  );
  return (
    <Navigate
      to={`${target}${location.search}${location.hash}`}
      replace
    />
  );
}
