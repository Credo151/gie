import React, { useMemo, useState } from "react";
import authService from "../../../services/authService";
import { evaluatePassword, passwordProblem } from "../../../utils/passwordPolicy";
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

function PasswordInput({ id, label, value, onChange, autoComplete, disabled }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="pwd-form__field">
      <label htmlFor={id}>{label}</label>
      <div className="pwd-form__input">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          disabled={disabled}
          required
        />
        <button
          type="button"
          className="pwd-form__toggle"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
        >
          <EyeIcon open={visible} />
        </button>
      </div>
    </div>
  );
}

/**
 * @param {{ forced?: boolean, onSuccess?: (user: object) => void, onCancel?: () => void }} props
 */
export default function ChangePasswordForm({ forced = false, onSuccess, onCancel }) {
  const user = authService.getUser();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const rules = useMemo(() => evaluatePassword(newPassword), [newPassword]);
  const confirmTouched = confirmPassword.length > 0;
  const confirmMatches = confirmTouched && confirmPassword === newPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const problem = passwordProblem(newPassword, {
      username: user?.username,
      email: user?.email,
    });
    if (problem) return setError(problem);
    if (newPassword !== confirmPassword) {
      return setError("La confirmation ne correspond pas au nouveau mot de passe");
    }
    if (newPassword === currentPassword) {
      return setError("Le nouveau mot de passe doit être différent de l'actuel");
    }

    setLoading(true);
    try {
      const data = await authService.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      onSuccess?.(data.user);
    } catch (err) {
      setError(err.message || "Impossible de changer le mot de passe");
    } finally {
      setLoading(false);
    }
    return undefined;
  };

  return (
    <form className="pwd-form" onSubmit={handleSubmit} noValidate>
      {forced ? (
        <p className="pwd-form__forced-hint">
          Étape 1 : collez le <strong>mot de passe temporaire</strong> affiché
          au super-admin (ou reçu par e-mail). Étape 2 : choisissez votre
          nouveau mot de passe personnel.
        </p>
      ) : null}

      <PasswordInput
        id="pwd-current"
        label={
          forced
            ? "Mot de passe temporaire (communiqué par le super-admin)"
            : "Mot de passe actuel"
        }
        value={currentPassword}
        onChange={setCurrentPassword}
        autoComplete="current-password"
        disabled={loading}
      />
      <PasswordInput
        id="pwd-new"
        label="Nouveau mot de passe"
        value={newPassword}
        onChange={setNewPassword}
        autoComplete="new-password"
        disabled={loading}
      />

      <ul className="pwd-form__rules" aria-label="Règles du mot de passe">
        {rules.map((rule) => (
          <li key={rule.id} className={rule.ok ? "is-ok" : undefined}>
            <span aria-hidden>{rule.ok ? "✓" : "•"}</span> {rule.label}
          </li>
        ))}
      </ul>

      <PasswordInput
        id="pwd-confirm"
        label="Confirmer le nouveau mot de passe"
        value={confirmPassword}
        onChange={setConfirmPassword}
        autoComplete="new-password"
        disabled={loading}
      />
      {confirmTouched ? (
        <p className={`pwd-form__match${confirmMatches ? " is-ok" : " is-ko"}`}>
          {confirmMatches
            ? "Les mots de passe correspondent"
            : "Les mots de passe ne correspondent pas"}
        </p>
      ) : null}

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
          {loading ? "Enregistrement…" : "Changer mon mot de passe"}
        </button>
      </div>
    </form>
  );
}
