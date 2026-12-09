import React from "react";
import { Navigate, useNavigate } from "react-router-dom";
import authService from "../services/authService";
import { getHomeRouteForUser, mustChangePassword } from "../utils/authRedirect";
import BrandLogo from "../components/navigation/BrandLogo";
import ChangePasswordForm from "../components/features/account/ChangePasswordForm";
import "../styles/styles.css";
import "../styles/account-security.css";

/** Première connexion : le mot de passe temporaire doit être remplacé. */
export default function ChangerMotDePasse() {
  const navigate = useNavigate();
  const user = authService.getUser();

  if (!user) return <Navigate to={authService.getLoginPath()} replace />;
  if (!mustChangePassword(user)) {
    return <Navigate to={getHomeRouteForUser(user)} replace />;
  }

  const handleLogout = () => {
    const loginPath = authService.getLoginPath();
    navigate(loginPath, { replace: true });
    authService.logout();
  };

  return (
    <div className="login-page pwd-page">
      <div className="login-form">
        <div className="login-brand">
          <BrandLogo />
        </div>
        <h1>Choisissez votre mot de passe</h1>
        <p className="pwd-page__intro">
          Bienvenue {user.fullName || user.username}. Le premier champ doit
          contenir <strong>exactement</strong> le mot de passe temporaire
          communiqué par le super-admin — pas un mot de passe inventé. Ensuite,
          créez votre mot de passe personnel.
        </p>
        <ChangePasswordForm
          forced
          onSuccess={(updated) => navigate(getHomeRouteForUser(updated), { replace: true })}
        />
        <button type="button" className="pwd-page__logout" onClick={handleLogout}>
          Se déconnecter
        </button>
      </div>
    </div>
  );
}
