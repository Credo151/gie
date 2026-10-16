import { Navigate, useLocation } from "react-router-dom";

/** Redirige /ressources-humaines/* vers /rh/* en conservant le sous-chemin. */
export default function LegacyRhRedirect() {
  const location = useLocation();
  const target = location.pathname.replace(
    /^\/ressources-humaines/,
    "/rh",
  );
  return (
    <Navigate
      to={`${target}${location.search}${location.hash}`}
      replace
    />
  );
}
