import React from "react";
import ImagePreviewStub from "../../components/ui/ImagePreviewStub";
import StatusPill from "../../components/ui/StatusPill";
import {
  IconRhPaieDownload,
  IconRhPaieEye,
  IconRhPaieMail,
  IconRhPaieValidate,
} from "../../components/icons/RhPaieIcons";
import { bulletinCurrency, formatCurrency } from "../../utils/currency";

const STATUT_TONE = {
  Payé: "active",
  Validé: "active",
  "En attente": "busy",
  Annulé: "inactive",
  Rejeté: "inactive",
};

/**
 * Colonnes tableau — gestion de la paie (bulletins).
 */
export function buildPaieListTableColumns({
  onView,
  onSendMail,
  onDownload,
  onValidate,
  validatingId = null,
}) {
  return [
    {
      key: "fullName",
      header: "Nom & Prénom",
      render: (row) => (
        <div className="rh-employe-name-cell">
          <ImagePreviewStub
            name={row.fullName}
            src={row.avatarUrl}
            className="rh-employe-avatar"
          />
          <span>{row.fullName}</span>
        </div>
      ),
    },
    {
      key: "matricule",
      header: "Matricule",
      render: (row) => row.matricule,
    },
    {
      key: "departement",
      header: "Département",
      render: (row) => row.departement,
    },
    {
      key: "periode",
      header: "Période",
      render: (row) => row.periodeLabel,
    },
    {
      key: "netAPayer",
      header: "Net à payer",
      render: (row) => formatCurrency(row.netAPayer, bulletinCurrency(row)),
    },
    {
      key: "statut",
      header: "Statut",
      align: "center",
      headerClassName: "rh-paie-col-statut",
      cellClassName: "rh-paie-col-statut",
      render: (row) => (
        <StatusPill status={row.statut} toneByStatus={STATUT_TONE} />
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "center",
      headerClassName: "rh-paie-col-actions",
      cellClassName: "rh-paie-col-actions",
      render: (row) => {
        const canValidate = Boolean(onValidate) && row.statut === "En attente";
        const isValidating = String(validatingId) === String(row.id);
        return (
          <div className="rh-paie-row-actions">
            {canValidate ? (
              <button
                type="button"
                className="rh-paie-action-btn rh-paie-action-btn--validate"
                aria-label={`Valider le bulletin de ${row.fullName}`}
                title="Valider et publier dans l'espace employé"
                disabled={isValidating}
                onClick={() => onValidate?.(row)}
              >
                <IconRhPaieValidate />
              </button>
            ) : null}
            <button
              type="button"
              className="rh-paie-action-btn"
              aria-label={`Voir le bulletin de ${row.fullName}`}
              onClick={() => onView?.(row)}
            >
              <IconRhPaieEye />
            </button>
            <button
              type="button"
              className="rh-paie-action-btn"
              aria-label={`Envoyer le bulletin de ${row.fullName} par mail`}
              onClick={() => onSendMail?.(row)}
            >
              <IconRhPaieMail />
            </button>
            <button
              type="button"
              className="rh-paie-action-btn"
              aria-label={`Télécharger le bulletin de ${row.fullName}`}
              onClick={() => onDownload?.(row)}
            >
              <IconRhPaieDownload />
            </button>
          </div>
        );
      },
    },
  ];
}
