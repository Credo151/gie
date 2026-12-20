import React, { useState } from "react";
import Modal from "../../ui/Modal";
import ChangeEmailForm from "./ChangeEmailForm";

export default function ChangeEmailModal({ isOpen, onClose, currentEmail = "", onUpdated }) {
  const [result, setResult] = useState(null);

  const handleClose = () => {
    setResult(null);
    onClose();
  };

  const handleSuccess = (data) => {
    setResult(data || {});
    onUpdated?.(data);
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Changer mon e-mail" size="sm">
      {result ? (
        <div className="pwd-form__success">
          <p className="pwd-form__hint">
            Ouvrez le message reçu sur <strong>{result.pendingEmail}</strong> et
            cliquez sur le lien (valable 24 heures) pour valider cette adresse.
          </p>
          <div className="pwd-form__actions">
            <button type="button" className="btn-primary" onClick={handleClose}>
              Fermer
            </button>
          </div>
        </div>
      ) : (
        <ChangeEmailForm
          currentEmail={currentEmail}
          onSuccess={handleSuccess}
          onCancel={handleClose}
        />
      )}
    </Modal>
  );
}
