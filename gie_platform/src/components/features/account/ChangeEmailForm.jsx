import React, { useState } from "react";
import authService from "../../../services/authService";
import "../../../styles/account-security.css";

function EyeIcon({ open }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {open ? null : <path d="M4 4l16 16" />}
    </svg>
  );
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * @param {{ currentEmail?: string, onSuccess?: (data: object) => void, onCancel?: () => void }} props
 */
export default function ChangeEmailForm({ currentEmail = "", onSuccess, onCancel }) {
  const sessionUser = authService.getUser();
  const syncQuitusLogin =
    Boolean(sessionUser?.withQuitus) &&
    (sessionUser?.role === "company_admin" || sessionUser?.role === "admin");
  const [currentPassword, setCurrentPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const confirmTouched = confirmEmail.length > 0;
  const confirmMatches =
    confirmTouched &&
    confirmEmail.trim().toLowerCase() === newEmail.trim().toLowerCase();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const next = newEmail.trim().toLowerCase();
    const confirm = confirmEmail.trim().toLowerCase();
    const current = String(currentEmail || "").trim().toLowerCase();

    if (!currentPassword || !next || !confirm) {
      return setError("Tous les champs sont requis");
    }
    if (!EMAIL_PATTERN.test(next)) {
      return setError("L'adresse e-mail est invalide");
    }
    if (next !== confirm) {
      return setError("La confirmation ne correspond pas au nouvel e-mail");
    }
    if (current && next === current) {
      return setError("Le nouvel e-mail doit être différent de l'actuel");
    }

    setLoading(true);
    try {
      const data = await authService.changeEmail({
        currentPassword,
        newEmail: next,
        confirmEmail: confirm,
      });
      setCurrentPassword("");
      setNewEmail("");
      setConfirmEmail("");
      onSuccess?.(data);
    } catch (err) {
      setError(err.message || "Impossible de changer l'e-mail");
    } finally {
      setLoading(false);
    }
    return undefined;
  };

  return (
    <form className="pwd-form" onSubmit={handleSubmit} noValidate>
      <p className="pwd-form__forced-hint">
        Cet e-mail sert à la <strong>connexion</strong>. Un lien de confirmation
        sera envoyé à la <strong>nouvelle adresse.</strong>
        {syncQuitusLogin
          ? " Après confirmation, Quitus sera informé et renverra ses accès à cette adresse."
          : ""}
      </p>

      {currentEmail ? (
        <div className="pwd-form__field">
          <label htmlFor="email-current">E-mail actuel</label>
          <div className="pwd-form__input">
            <input
              id="email-current"
              type="email"
              value={currentEmail}
              readOnly
              disabled
            />
          </div>
        </div>
      ) : null}

      <div className="pwd-form__field">
        <label htmlFor="email-new">Nouvel e-mail</label>
        <div className="pwd-form__input">
          <input
            id="email-new"
            type="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            autoComplete="email"
            disabled={loading}
            required
          />
        </div>
      </div>

      <div className="pwd-form__field">
        <label htmlFor="email-confirm">Confirmer le nouvel e-mail</label>
        <div className="pwd-form__input">
          <input
            id="email-confirm"
            type="email"
            value={confirmEmail}
            onChange={(e) => setConfirmEmail(e.target.value)}
            autoComplete="email"
            disabled={loading}
            required
          />
        </div>
      </div>
      {confirmTouched ? (
        <p className={`pwd-form__match${confirmMatches ? " is-ok" : " is-ko"}`}>
          {confirmMatches
            ? "Les adresses correspondent"
            : "Les adresses ne correspondent pas"}
        </p>
      ) : null}

      <div className="pwd-form__field">
        <label htmlFor="email-pwd">Mot de passe actuel</label>
        <div className="pwd-form__input">
          <input
            id="email-pwd"
            type={passwordVisible ? "text" : "password"}
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            autoComplete="current-password"
            disabled={loading}
            required
          />
          <button
            type="button"
            className="pwd-form__toggle"
            onClick={() => setPasswordVisible((v) => !v)}
            aria-label={
              passwordVisible ? "Masquer le mot de passe" : "Afficher le mot de passe"
            }
          >
            <EyeIcon open={passwordVisible} />
          </button>
        </div>
      </div>

      {error ? (
        <div className="pwd-form__error" role="alert">
          {error}
        </div>
      ) : null}

      <div className="pwd-form__actions">
        {onCancel ? (
          <button type="button" className="btn-outline" onClick={onCancel} disabled={loading}>
            Annuler
          </button>
        ) : null}
        <button type="submit" className="btn-primary" disabled={loading}>
          {loading ? "Envoi…" : "Envoyer le lien de confirmation"}
        </button>
      </div>
    </form>
  );
}
