import React from "react";
import Modal from "../../components/ui/Modal";

const rejectedSentence = (n) =>
  n > 1 ? `${n} lignes n'ont pas été importées.` : "1 ligne n'a pas été importée.";

function IssueList({ title, items }) {
  if (!items.length) return null;
  return (
    <section className="crm-import-report-section">
      <h3 className="crm-import-report-section-title">{title}</h3>
      <ul className="crm-import-report-list">
        {items.map((item, index) => (
          <li key={`${item.ligne}-${index}`}>
            <span className="crm-import-report-line">Ligne {item.ligne}</span>
            {item.nom ? <strong>{item.nom}</strong> : null}
            <span className="crm-import-report-reason">{item.raison}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Bilan d'un import de clients.
 * @param {{ open: boolean, onClose: () => void, report: null | {
 *   createdCount: number,
 *   duplicates: { ligne: number, nom: string, raison: string }[],
 *   invalid: { ligne: number, nom: string, raison: string }[],
 * } }} props
 */
export default function ClientsImportReportModal({ open, onClose, report }) {
  if (!report) return null;
  const { createdCount, duplicates, invalid } = report;
  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title="Bilan de l'import"
      className="crm-import-report"
      footer={
        <button type="button" className="btn-primary" onClick={onClose}>
          Fermer
        </button>
      }
    >
      <div className="crm-import-report-summary">
        <div className="crm-import-report-stat crm-import-report-stat--ok">
          <span className="crm-import-report-stat-value">{createdCount}</span>
          <span>{createdCount > 1 ? "clients créés" : "client créé"}</span>
        </div>
        <div className="crm-import-report-stat crm-import-report-stat--warn">
          <span className="crm-import-report-stat-value">{duplicates.length}</span>
          <span>{duplicates.length > 1 ? "doublons ignorés" : "doublon ignoré"}</span>
        </div>
        <div className="crm-import-report-stat crm-import-report-stat--error">
          <span className="crm-import-report-stat-value">{invalid.length}</span>
          <span>{invalid.length > 1 ? "lignes invalides" : "ligne invalide"}</span>
        </div>
      </div>
      {!duplicates.length && !invalid.length ? (
        <p className="crm-import-report-note">
          Toutes les lignes du fichier ont été importées.
        </p>
      ) : (
        <p className="crm-import-report-note">
          {rejectedSentence(duplicates.length + invalid.length)} Un doublon a le
          même e-mail ou le même téléphone qu'un client existant ou qu'une ligne
          précédente du fichier.
        </p>
      )}
      <IssueList title="Doublons ignorés" items={duplicates} />
      <IssueList title="Lignes invalides" items={invalid} />
    </Modal>
  );
}
