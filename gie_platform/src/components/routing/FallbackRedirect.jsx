import { Navigate } from "react-router-dom";
import authService from "../../services/authService";
import { getHomeRouteForUser } from "../../utils/authRedirect";

/** URL inconnue : accueil du compte connecté, sinon page de connexion. */
export default function FallbackRedirect() {
  const user = authService.getUser();
  const target = user ? getHomeRouteForUser(user) : authService.getLoginPath();
  return <Navigate to={target} replace />;
}
