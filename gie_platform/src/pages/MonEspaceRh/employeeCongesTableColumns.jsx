import React from "react";
import { Link } from "react-router-dom";
import StatusPill from "../../components/ui/StatusPill";

const STATUT_TONE = {
  Validé: "active",
  "En attente": "busy",
  Refusé: "inactive",
};

/** Colonnes tableau — demandes de congé (portail employé). */
export function buildEmployeeCongesTableColumns({ onView } = {}) {
  return [
    {
      key: "numero",
      header: "N°",
      align: "center",
      headerClassName: "rh-conges-col-numero",
      cellClassName: "rh-conges-col-numero",
      render: (_row, index) => index + 1,
    },
    {
      key: "reference",
      header: "Référence",
      render: (row) => row.reference || "—",
    },
    {
      key: "typeConge",
      header: "Type de congé",
      render: (row) => row.typeConge,
    },
    {
      key: "dateDebut",
      header: "Date de début",
      render: (row) => row.dateDebutLabel || row.dateDebut || "—",
    },
    {
      key: "dateFin",
      header: "Date de fin",
      render: (row) => row.dateFinLabel || row.dateFin || "—",
    },
    {
      key: "nbJours",
      header: "Durée",
      align: "center",
      headerClassName: "rh-conges-col-days",
      cellClassName: "rh-conges-col-days",
      render: (row) => `${row.nbJours ?? "—"} jour(s)`,
    },
    {
      key: "statut",
      header: "Statut",
      align: "center",
      headerClassName: "rh-conges-col-statut",
      cellClassName: "rh-conges-col-statut",
      render: (row) => (
        <StatusPill
          status={row.statut}
          toneByStatus={STATUT_TONE}
          activeWhen="Validé"
        />
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "center",
      headerClassName: "rh-conges-col-actions",
      cellClassName: "rh-conges-col-actions",
      render: (row) => (
        <Link
          to={`/mon-espace/conges/${row.id}`}
          className="employee-conges-action-link"
          onClick={(e) => {
            e.stopPropagation();
            onView?.(row);
          }}
        >
          Voir le détail
        </Link>
      ),
    },
  ];
}
