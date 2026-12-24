import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import BrandLogo from "../components/navigation/BrandLogo";
import PasswordVisibilityToggle from "../components/auth/PasswordVisibilityToggle";
import authService from "../services/authService";
import { LOGIN_ENTRY } from "../constants/routes";
import { evaluatePassword, passwordProblem } from "../utils/passwordPolicy";
import { setDocumentTitle } from "../utils/documentTitle";
import "../styles/styles.css";
import "../styles/account-security.css";

/**
 * Confirmation d'une nouvelle adresse e-mail de connexion :
 * - mode standard : confirmation directe (changement initié par le titulaire)
 * - mode=setup : confirmation + définition d'un nouveau mot de passe (initié par l'entreprise parente)
 */
export default function ConfirmerEmail() {
  const [searchParams] = useSearchParams();
  const token = String(searchParams.get("token") || "").trim();
  const isSetupMode =
    String(searchParams.get("mode") || "").trim().toLowerCase() === "setup";

  const [status, setStatus] = useState(token ? "loading" : "invalid");
  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Le jeton est à usage unique : une seule requête au montage, même en StrictMode.
  const started = useRef(false);

  const rules = useMemo(() => evaluatePassword(newPassword), [newPassword]);
  const confirmTouched = confirmPassword.length > 0;
  const confirmMatches = confirmTouched && confirmPassword === newPassword;

  useEffect(() => {
    setDocumentTitle(
      isSetupMode
        ? "Confirmer mon adresse et définir mon mot de passe"
        : "Confirmer mon adresse e-mail",
    );
  }, [isSetupMode]);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;

    if (isSetupMode) {
      authService
        .checkAdminEmailChangeToken(token)
        .then((data) => {
          setEmail(data?.email || "");
          setCompanyName(data?.companyName || "");
          setStatus("form");
        })
        .catch((err) => {
          setError(err.message || "Lien invalide ou expiré");
          setStatus("error");
        });
      return;
    }

    authService
      .confirmEmailChange(token)
      .then((data) => {
        setEmail(data?.email || "");
        setStatus("done");
      })
      .catch((err) => {
        setError(err.message || "Impossible de confirmer l'adresse e-mail");
        setStatus("error");
      });
  }, [token, isSetupMode]);

  const handleSetupSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    const problem = passwordProblem(newPassword, { email });
    if (problem) {
      setFormError(problem);
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError("La confirmation ne correspond pas au nouveau mot de passe");
      return;
    }

    setSubmitting(true);
    try {
      const data = await authService.confirmAdminEmailAndPassword({
        token,
        newPassword,
        confirmPassword,
      });
      if (data?.email) setEmail(data.email);
      setStatus("done");
    } catch (err) {
      setFormError(err.message || "Impossible d'enregistrer le mot de passe");
    } finally {
      setSubmitting(false);
    }
  };

  const content = (
    <div className="form-body">
      <div className="login-brand">
        <BrandLogo />
      </div>
      <h1>
        {isSetupMode
          ? "Confirmer mon adresse et définir mon mot de passe"
          : "Confirmer mon adresse e-mail"}
      </h1>

      {status === "loading" ? (
        <p className="pwd-page__intro">Vérification du lien en cours…</p>
      ) : null}

      {status === "form" ? (
        <>
          <p className="pwd-page__intro">
            Confirmez votre nouvelle adresse de connexion administrateur
            {companyName ? (
              <>
                {" "}
                pour <strong>{companyName}</strong>
              </>
            ) : null}{" "}
            en choisissant votre mot de passe.
          </p>

          <div className="form-field">
            <label htmlFor="confirm-admin-email">Nouvelle adresse e-mail</label>
            <div className="input-container">
              <input
                id="confirm-admin-email"
                type="email"
                value={email}
                readOnly
                autoComplete="username"
                className="pwd-form__readonly"
              />
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="confirm-admin-new">Nouveau mot de passe</label>
            <div className="input-container">
              <input
                id="confirm-admin-new"
                type={showNew ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                disabled={submitting}
                required
              />
              <PasswordVisibilityToggle
                visible={showNew}
                onToggle={() => setShowNew((v) => !v)}
                disabled={submitting}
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
            <label htmlFor="confirm-admin-repeat">
              Confirmer votre mot de passe
            </label>
            <div className="input-container">
              <input
                id="confirm-admin-repeat"
                type={showConfirm ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                disabled={submitting}
                required
              />
              <PasswordVisibilityToggle
                visible={showConfirm}
                onToggle={() => setShowConfirm((v) => !v)}
                disabled={submitting}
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

          {formError ? (
            <div className="error-message" role="alert">
              {formError}
            </div>
          ) : null}

          <div className="button-row">
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting
                ? "Confirmation…"
                : "Confirmer et enregistrer le mot de passe"}
            </button>
          </div>
        </>
      ) : null}

      {status === "done" ? (
        <>
          <p className="pwd-page__intro">
            {isSetupMode ? (
              <>
                Votre nouvelle adresse
                {email ? (
                  <>
                    {" "}
                    <strong>{email}</strong>
                  </>
                ) : null}{" "}
                est confirmée et votre nouveau mot de passe a été enregistré.
                Vous pouvez maintenant vous connecter.
              </>
            ) : (
              <>
                Votre nouvelle adresse
                {email ? (
                  <>
                    {" "}
                    <strong>{email}</strong>
                  </>
                ) : null}{" "}
                est confirmée. Pour votre sécurité, vos sessions ont été fermées
                : reconnectez-vous avec cette adresse et votre mot de passe
                actuel.
              </>
            )}
          </p>
          <div className="button-row">
            <Link to={LOGIN_ENTRY} className="btn-primary">
              Se connecter
            </Link>
          </div>
        </>
      ) : null}

      {status === "invalid" ? (
        <div className="error-message" role="alert">
          Lien incomplet ou invalide. Rouvrez le bouton reçu par e-mail, ou{" "}
          <Link to={LOGIN_ENTRY}>connectez-vous</Link>.
        </div>
      ) : null}

      {status === "error" ? (
        <>
          <div className="error-message" role="alert">
            {error}
          </div>
          <p className="login-register-hint">
            {isSetupMode ? (
              <>
                Demandez à l&apos;entreprise parente de renvoyer la modification
                depuis la fiche de l&apos;entité, ou{" "}
                <Link to={LOGIN_ENTRY}>connectez-vous</Link>.
              </>
            ) : (
              <>
                <Link to={LOGIN_ENTRY}>Se connecter</Link> puis refaire la
                demande depuis le menu « Changer mon e-mail ».
              </>
            )}
          </p>
        </>
      ) : null}
    </div>
  );

  return (
    <div className="login-page pwd-page">
      {status === "form" ? (
        <form
          className="login-form pwd-form"
          onSubmit={handleSetupSubmit}
          noValidate
        >
          {content}
        </form>
      ) : (
        <div className="login-form pwd-form">{content}</div>
      )}
    </div>
  );
}
