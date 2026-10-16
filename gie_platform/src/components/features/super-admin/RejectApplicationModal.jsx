import React, { useEffect, useState } from "react";
import SurfaceModal from "../../ui/SurfaceModal";
import { REJECTION_REASONS } from "../../../constants/applicationReasons";

const noop = () => {};

/** Refus d'une demande d'inscription : motifs + message envoyé au candidat par e-mail. */
export default function RejectApplicationModal({
  open,
  companyName,
  contactEmail,
  initialNote = "",
  working = false,
  error = "",
  onCancel,
  onConfirm,
}) {
  const [reasons, setReasons] = useState([]);
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    if (!open) return;
    setReasons([]);
    setMessage("");
    setNote(initialNote);
    setLocalError("");
  }, [open, initialNote]);

  const toggle = (key) => {
    setLocalError("");
    setReasons((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const otherSelected = reasons.includes("other");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!reasons.length) {
      setLocalError("Cochez au moins un motif de refus.");
      return;
    }
    if (otherSelected && !message.trim()) {
      setLocalError("Précisez le motif « Autre » dans le message au candidat.");
      return;
    }
    onConfirm({ reasons, message: message.trim(), note: note.trim() });
  };

  return (
    <SurfaceModal
      open={open}
      onClose={working ? noop : onCancel}
      className="products-modal--center admin-reject-modal"
      ariaLabel="Refuser la demande"
    >
      <form className="admin-reject-modal__form" onSubmit={handleSubmit}>
        <div className="admin-reject-modal__head">
          <h3>Refuser la demande</h3>
          <p>
            {companyName ? <strong>{companyName}</strong> : null}
            {contactEmail ? (
              <>
                {" "}— le candidat sera informé par e-mail à <strong>{contactEmail}</strong>.
              </>
            ) : null}
          </p>
        </div>

        <fieldset className="admin-reject-modal__reasons">
          <legend>Motifs du refus</legend>
          {REJECTION_REASONS.map((reason) => (
            <label
              key={reason.key}
              className={`admin-reject-reason${reasons.includes(reason.key) ? " is-checked" : ""}`}
            >
              <input
                type="checkbox"
                checked={reasons.includes(reason.key)}
                onChange={() => toggle(reason.key)}
                disabled={working}
              />
              <span>{reason.label}</span>
            </label>
          ))}
        </fieldset>

        <label className="admin-field">
          <span>
            Message au candidat {otherSelected ? "(obligatoire)" : "(recommandé)"}
          </span>
          <textarea
            className="crm-input"
            rows="4"
            maxLength={1500}
            value={message}
            disabled={working}
            onChange={(e) => {
              setMessage(e.target.value);
              setLocalError("");
            }}
            placeholder="Ex. : merci de joindre le RCCM et l'attestation fiscale à jour, et de corriger l'adresse du siège."
          />
          <small className="admin-reject-modal__hint">
            Inclus dans l&apos;e-mail : indiquez précisément ce qui manque ou ce qui doit être corrigé.
          </small>
        </label>

        <label className="admin-field">
          <span>Note interne (facultatif, non envoyée)</span>
          <textarea
            className="crm-input"
            rows="2"
            maxLength={500}
            value={note}
            disabled={working}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>

        {localError || error ? <p className="admin-error">{localError || error}</p> : null}

        <div className="admin-form-actions">
          <button type="button" className="btn-outline" onClick={onCancel} disabled={working}>
            Annuler
          </button>
          <button type="submit" className="btn-primary admin-reject-modal__submit" disabled={working}>
            {working ? "Envoi…" : "Refuser et informer le candidat"}
          </button>
        </div>
      </form>
    </SurfaceModal>
  );
}
