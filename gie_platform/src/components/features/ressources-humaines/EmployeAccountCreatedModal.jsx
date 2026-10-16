import React, { useState } from "react";
import SurfaceModal from "../../ui/SurfaceModal";

function CopyField({ label, value }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(String(value));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.alert("Impossible de copier dans le presse-papiers.");
    }
  };

  return (
    <div className="rh-account-modal__field">
      <span className="rh-account-modal__label">{label}</span>
      <div className="rh-account-modal__value-row">
        <code className="rh-account-modal__value">{value}</code>
        <button type="button" className="rh-account-modal__copy" onClick={handleCopy}>
          {copied ? "Copié" : "Copier"}
        </button>
      </div>
    </div>
  );
}

/** Modale affichée après création d'un compte (employé ou staff GIE). */
export default function EmployeAccountCreatedModal({
  open,
  onClose,
  account,
  employeName,
  title = "Employé et compte créés",
  introPrefix = "Le compte portail de",
}) {
  if (!account) return null;

  const mailStatus = account.emailSent
    ? "Un email contenant les identifiants a été envoyé."
    : account.emailSimulated || account.simulated
      ? "Mode développement : l'email n'a pas été envoyé (SMTP non configuré). Communiquez les identifiants manuellement."
      : account.emailError
        ? `L'email n'a pas pu être envoyé (${account.emailError}). Communiquez les identifiants manuellement.`
        : "Communiquez ces identifiants à l'utilisateur.";

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className="products-modal--center rh-account-modal"
      ariaLabel="Compte créé"
    >
      <div className="product-success-icon" aria-hidden>
        <span className="rh-account-modal__icon">✓</span>
      </div>
      <h3 className="product-success-title">{title}</h3>
      {employeName ? (
        <p className="rh-account-modal__intro">
          {introPrefix} <strong>{employeName}</strong> est prêt.
        </p>
      ) : null}
      {account.roleLabel ? (
        <p className="rh-account-modal__intro">
          Rôle : <strong>{account.roleLabel}</strong>
        </p>
      ) : null}
      {account.temporaryPassword ? (
        <p className="rh-account-modal__hint">
          Conservez ces identifiants : le mot de passe ne sera plus affiché après fermeture.
        </p>
      ) : null}

      <div className="rh-account-modal__credentials">
        <CopyField label="Email" value={account.email} />
        <CopyField label="Identifiant" value={account.username} />
        {account.temporaryPassword ? (
          <CopyField label="Mot de passe temporaire" value={account.temporaryPassword} />
        ) : null}
      </div>

      <p className={`rh-account-modal__mail-status${account.emailSent ? " is-success" : ""}`}>
        {mailStatus}
      </p>

      <button type="button" className="product-success-btn" onClick={onClose}>
        Fermer
      </button>
    </SurfaceModal>
  );
}
