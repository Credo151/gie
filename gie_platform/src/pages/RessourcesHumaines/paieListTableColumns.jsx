import React from "react";
import ImagePreviewStub from "../../components/ui/ImagePreviewStub";
import StatusPill from "../../components/ui/StatusPill";
import {
  IconRhPaieDownload,
  IconRhPaieEye,
  IconRhPaieMail,
} from "../../components/icons/RhPaieIcons";
import { formatMontantFcfa } from "../../services/paieService";

const STATUT_TONE = {
  Payé: "active",
  "En attente": "busy",
  Rejeté: "inactive",
};

/**
 * Colonnes tableau — gestion de la paie (bulletins).
 */
export function buildPaieListTableColumns({ onView, onSendMail, onDownload }) {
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
      render: (row) => formatMontantFcfa(row.netAPayer),
    },
    {
      key: "statut",
      header: "Statut",
      align: "center",
      headerClassName: "rh-paie-col-statut",
      cellClassName: "rh-paie-col-statut",
      render: (row) => (
        <StatusPill
          status={row.statut}
          toneByStatus={STATUT_TONE}
          activeWhen="Payé"
        />
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "center",
      headerClassName: "rh-paie-col-actions",
      cellClassName: "rh-paie-col-actions",
      render: (row) => (
        <div className="rh-paie-row-actions">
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
      ),
    },
  ];
}
