import React from "react";
import ImagePreviewStub from "../../components/ui/ImagePreviewStub";
import StatusPill from "../../components/ui/StatusPill";
import { IconRhPaieEye } from "../../components/icons/RhPaieIcons";

const STATUT_TONE = {
  Présent: "active",
  Absent: "inactive",
  "En retard": "busy",
  "En congé": "busy",
};

/**
 * Colonnes tableau — liste des présences RH.
 */
export function buildPresencesListTableColumns({ onView }) {
  return [
    {
      key: "date",
      header: "Date",
      render: (row) => row.dateLabel || row.date,
    },
    {
      key: "employe",
      header: "Employé",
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
      key: "departement",
      header: "Département",
      render: (row) => row.departement,
    },
    {
      key: "heureEntree",
      header: "Heure d'entrée",
      render: (row) => row.heureEntree,
    },
    {
      key: "heureSortie",
      header: "Heure de sortie",
      render: (row) => row.heureSortie,
    },
    {
      key: "statut",
      header: "Statut",
      align: "center",
      headerClassName: "rh-presences-col-statut",
      cellClassName: "rh-presences-col-statut",
      render: (row) => (
        <StatusPill status={row.statut} toneByStatus={STATUT_TONE} activeWhen="Présent" />
      ),
    },
    {
      key: "heuresTravaillees",
      header: "Heures travaillées",
      render: (row) => row.heuresTravaillees,
    },
    {
      key: "actions",
      header: "Actions",
      align: "center",
      headerClassName: "rh-presences-col-actions",
      cellClassName: "rh-presences-col-actions",
      render: (row) => (
        <div className="rh-presences-row-actions">
          <button
            type="button"
            className="rh-presences-action-btn"
            aria-label={`Voir la présence de ${row.fullName}`}
            onClick={() => onView?.(row)}
          >
            <IconRhPaieEye />
          </button>
        </div>
      ),
    },
  ];
}
