import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import BrandLogo from "../components/navigation/BrandLogo";
import PasswordVisibilityToggle from "../components/auth/PasswordVisibilityToggle";
import authService from "../services/authService";
import { LOGIN_ENTRY, REGISTER } from "../constants/routes";
import { getHomeRouteForUser } from "../utils/authRedirect";
import { evaluatePassword, passwordProblem } from "../utils/passwordPolicy";
import { setDocumentTitle } from "../utils/documentTitle";
import "../styles/styles.css";
import "../styles/account-security.css";

/** Définition du mot de passe depuis le lien e-mail (sans connexion préalable). */
export default function DefinirMotDePasse() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const email = String(searchParams.get("email") || "")
    .trim()
    .toLowerCase();
  const token = String(searchParams.get("token") || "").trim();

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const rules = useMemo(() => evaluatePassword(newPassword), [newPassword]);
  const confirmTouched = confirmPassword.length > 0;
  const confirmMatches = confirmTouched && confirmPassword === newPassword;
  const linkInvalid = !email || !token;

  useEffect(() => {
    setDocumentTitle("Définir mon mot de passe");
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (linkInvalid) {
      setError("Lien invalide. Utilisez le bouton reçu par e-mail.");
      return;
    }
    const problem = passwordProblem(newPassword, { email });
    if (problem) {
      setError(problem);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("La confirmation ne correspond pas au nouveau mot de passe");
      return;
    }

    setLoading(true);
    try {
      const data = await authService.setPasswordFromInvite({
        token,
        newPassword,
        confirmPassword,
      });
      authService.setLoginSource("production");
      navigate(getHomeRouteForUser(data.user), { replace: true });
    } catch (err) {
      setError(err.message || "Impossible d'enregistrer le mot de passe");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page pwd-page">
      <form className="login-form pwd-form" onSubmit={handleSubmit} noValidate>
        <div className="form-body">
          <div className="login-brand">
            <BrandLogo />
          </div>
          <h1>Définir mon mot de passe</h1>
          <p className="pwd-page__intro">
            Choisissez votre mot de passe définitif pour accéder à la plateforme.
          </p>

          {linkInvalid ? (
            <div className="error-message" role="alert">
              Lien incomplet ou invalide. Rouvrez le bouton « Définir mon mot de
              passe » depuis votre e-mail, ou{" "}
              <Link to={LOGIN_ENTRY}>connectez-vous</Link>.
            </div>
          ) : (
            <>
              <div className="form-field">
                <label htmlFor="setup-email">E-mail</label>
                <div className="input-container">
                  <input
                    id="setup-email"
                    type="email"
                    value={email}
                    readOnly
                    autoComplete="username"
                    className="pwd-form__readonly"
                  />
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="setup-new">Nouveau mot de passe</label>
                <div className="input-container">
                  <input
                    id="setup-new"
                    type={showNew ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                    disabled={loading}
                    required
                  />
                  <PasswordVisibilityToggle
                    visible={showNew}
                    onToggle={() => setShowNew((v) => !v)}
                    disabled={loading}
                  />
                </div>
              </div>

              <ul className="pwd-form__rules" aria-label="Règles du mot de passe">
                {rules.map((rule) => (
                  <li key={rule.id} className={rule.ok ? "is-ok" : undefined}>
                    <span aria-hidden>{rule.ok ? "✓" : "•"}</span> {rule.label}
                  </li>
                ))}
              </ul>

              <div className="form-field">
                <label htmlFor="setup-confirm">Confirmer votre mot de passe</label>
                <div className="input-container">
                  <input
                    id="setup-confirm"
                    type={showConfirm ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    disabled={loading}
                    required
                  />
                  <PasswordVisibilityToggle
                    visible={showConfirm}
                    onToggle={() => setShowConfirm((v) => !v)}
                    disabled={loading}
                  />
                </div>
              </div>

              {confirmTouched ? (
                <p
                  className={`pwd-form__match${confirmMatches ? " is-ok" : " is-ko"}`}
                >
                  {confirmMatches
                    ? "Les mots de passe correspondent"
                    : "Les mots de passe ne correspondent pas"}
                </p>
              ) : null}

              {error ? (
                <div className="error-message" role="alert">
                  {error}
                </div>
              ) : null}

              <div className="button-row">
                <button type="submit" className="btn-primary" disabled={loading}>
                  {loading ? "Enregistrement…" : "Enregistrer et accéder"}
                </button>
              </div>
            </>
          )}

          <p className="login-register-hint">
            Déjà un compte ? <Link to={LOGIN_ENTRY}>Se connecter</Link>
            {" · "}
            <Link to={REGISTER}>S&apos;inscrire</Link>
          </p>
        </div>
      </form>
    </div>
  );
}
