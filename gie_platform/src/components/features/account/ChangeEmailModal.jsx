import React, { useState } from "react";
import Modal from "../../ui/Modal";
import ChangeEmailForm from "./ChangeEmailForm";

export default function ChangeEmailModal({ isOpen, onClose, currentEmail = "", onUpdated }) {
  const [done, setDone] = useState(false);
  const [newEmail, setNewEmail] = useState("");

  const handleClose = () => {
    setDone(false);
    setNewEmail("");
    onClose();
  };

  const handleSuccess = (data) => {
    const email = data?.user?.email || "";
    setNewEmail(email);
    setDone(true);
    onUpdated?.(data);
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Changer mon e-mail" size="sm">
      {done ? (
        <div className="pwd-form__success">
          <p>Votre e-mail a été modifié avec succès.</p>
          {newEmail ? (
            <p className="pwd-form__hint">
              Nouvelle adresse de connexion : <strong>{newEmail}</strong>
            </p>
          ) : null}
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
        <ChangeEmailForm
          currentEmail={currentEmail}
          onSuccess={handleSuccess}
          onCancel={handleClose}
        />
      )}
    </Modal>
  );
}
