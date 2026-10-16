import React, { useState } from "react";
import Modal from "../../ui/Modal";
import ChangePasswordForm from "./ChangePasswordForm";

export default function ChangePasswordModal({ isOpen, onClose }) {
  const [done, setDone] = useState(false);

  const handleClose = () => {
    setDone(false);
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Changer mon mot de passe" size="sm">
      {done ? (
        <div className="pwd-form__success">
          <p>Votre mot de passe a été modifié avec succès.</p>
          <p className="pwd-form__hint">
            Vos autres sessions ouvertes (autres navigateurs ou appareils) ont été
            déconnectées.
          </p>
          <div className="pwd-form__actions">
            <button type="button" className="btn-primary" onClick={handleClose}>
              Fermer
            </button>
          </div>
        </div>
      ) : (
        <ChangePasswordForm onSuccess={() => setDone(true)} onCancel={handleClose} />
      )}
    </Modal>
  );
}
