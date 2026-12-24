import React, { useEffect, useState } from "react";
import { getFactureRelances } from "../../services/factureService";

function formatRelanceDate(raw) {
  if (!raw) return "";
  const iso = String(raw).includes("T") ? raw : `${String(raw).replace(" ", "T")}Z`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Modale enrichie d'envoi de relance (mail ou SMS) avec historique et message personnalisé.
 */
export function ConfirmRelanceModal({
  open,
  type,
  facture = null,
  clientName,
  contact,
  onConfirm,
  onCancel,
}) {
  const [destinataire, setDestinataire] = useState("");
  const [customMessage, setCustomMessage] = useState("");
  const [history, setHistory] = useState([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setDestinataire(contact && contact !== "—" ? contact : "");
    setCustomMessage("");
    setError("");
    setSending(false);
    setHistory([]);
    if (facture?.id != null) {
      getFactureRelances(facture.id)
        .then((rows) => setHistory(Array.isArray(rows) ? rows : []))
        .catch(() => setHistory([]));
    }
  }, [open, contact, facture?.id]);

  if (!open) return null;

  const isMail = type === "mail";
  const soldeLabel = facture?.soldeAffiche || facture?.total || "—";

  const handleSubmit = async (e) => {
    e.preventDefault();
    const to = destinataire.trim();
    if (!to) {
      setError(
        isMail
          ? "Renseignez l'adresse e-mail du destinataire."
          : "Renseignez le numéro de téléphone du destinataire.",
      );
      return;
    }
    setSending(true);
    setError("");
    try {
      await onConfirm({ to, message: customMessage.trim() });
    } catch (err) {
      setError(err?.message || "Envoi de la relance impossible.");
      setSending(false);
    }
  };

  return (
    <div
      className="relance-modal-backdrop"
      role="presentation"
      onClick={onCancel}
      onKeyDown={(e) => e.key === "Escape" && !sending && onCancel()}
    >
      <form
        className="relance-modal relance-modal--rich"
        role="dialog"
        aria-modal="true"
        aria-labelledby="relance-modal-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <p id="relance-modal-title" className="relance-modal__title">
          {isMail ? "Relance par e-mail" : "Relance par SMS"}
          {facture?.facture ? ` — Facture ${facture.facture}` : ""}
        </p>

        <div className="relance-modal__summary">
          <div>
            <strong>Client :</strong> {clientName || facture?.client || "—"}
          </div>
          <div>
            <strong>Solde à régler :</strong> {soldeLabel}
          </div>
          {facture?.dateEcheanceAffiche ? (
            <div>
              <strong>Échéance :</strong> {facture.dateEcheanceAffiche}
              {facture.enRetard ? (
                <span className="relance-modal__overdue">
                  {" "}· En retard{facture.joursRetard ? ` (${facture.joursRetard} j)` : ""}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="enc-form">
          <label>
            {isMail ? "Adresse e-mail du destinataire" : "Numéro de téléphone"}
            <input
              type={isMail ? "email" : "tel"}
              className="crm-input"
              value={destinataire}
              onChange={(e) => setDestinataire(e.target.value)}
              placeholder={isMail ? "comptabilite@client.com" : "+228 90 00 00 00"}
              required
            />
          </label>
          <label>
            Message complémentaire (optionnel)
            <textarea
              className="crm-input relance-modal__textarea"
              rows={3}
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              placeholder="Ex. : Merci de nous confirmer la date prévisionnelle de virement."
            />
          </label>
        </div>

        {error ? <p className="relance-modal__error">{error}</p> : null}

        {history.length > 0 ? (
          <div className="relance-modal__history">
            <span className="relance-modal__history-title">
              Relances précédentes ({history.length})
            </span>
            <ul className="relance-modal__history-list">
              {history.slice(0, 4).map((h) => (
                <li key={h.id}>
                  <span>
                    {h.canal === "sms" ? "SMS" : "E-mail"} → {h.destinataire}
                  </span>
                  <span className="relance-modal__history-meta">
                    {formatRelanceDate(h.createdAt)} · {h.statut}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="relance-modal__actions">
          <button
            type="button"
            className="relance-modal__btn relance-modal__btn--secondary"
            disabled={sending}
            onClick={onCancel}
          >
            Annuler
          </button>
          <button
            type="submit"
            className="relance-modal__btn relance-modal__btn--primary"
            disabled={sending}
          >
            {sending ? "Envoi…" : "Envoyer la relance"}
          </button>
        </div>
      </form>
    </div>
  );
}
