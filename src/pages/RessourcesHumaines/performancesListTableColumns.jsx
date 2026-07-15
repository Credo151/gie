import React from "react";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import StatusPill from "../../components/ui/StatusPill";

const STATUT_TONE = {
  Terminé: "active",
  "En attente": "inactive",
  "En cours": "busy",
  "À faire": "neutral",
};

/**
 * Colonnes tableau — liste des performances/évaluations des employés.
 */
export function buildPerformancesListTableColumns({
  menuOpenId,
  setMenuOpenId,
  navigate,
  onDeleteRow,
}) {
  const actionItems = [
    { key: "view", label: "Voir détails", icon: "eye" },
    { key: "edit", label: "Modifier", icon: "edit" },
    { key: "delete", label: "Supprimer", icon: "trash", danger: true },
  ];

  return [
    {
      key: "employe",
      header: "Employé",
      render: (row) => row.employe,
    },
    {
      key: "departement",
      header: "Département",
      render: (row) => row.departement,
    },
    {
      key: "campagne",
      header: "Campagne",
      render: (row) => row.campagne,
    },
    {
      key: "scoreGlobal",
      header: "Score global",
      render: (row) => row.scoreGlobal,
    },
    {
      key: "manager",
      header: "Manager",
      render: (row) => row.manager,
    },
    {
      key: "dateEvaluation",
      header: "Date évaluation",
      render: (row) => row.dateEvaluation,
    },
    {
      key: "statut",
      header: "Statut",
      align: "center",
      headerClassName: "performances-col-statut",
      cellClassName: "performances-col-statut",
      render: (row) => (
        <StatusPill
          status={row.statut}
          toneByStatus={STATUT_TONE}
          activeWhen="Terminé"
        />
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "center",
      headerClassName: "performances-col-actions",
      cellClassName: "performances-col-actions",
      render: (row) => (
        <div
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <RowActionsMenu
            variant="crm"
            open={menuOpenId === row.id}
            onOpenChange={(v) => setMenuOpenId(v ? row.id : null)}
            items={actionItems}
            onAction={(key) => {
              if (key === "view") {
                setMenuOpenId(null);
                navigate?.(`/ressources-humaines/performances/${row.id}`);
                return;
              }
              if (key === "edit") {
                setMenuOpenId(null);
                navigate?.(
                  `/ressources-humaines/performances/${row.id}/modifier`,
                );
                return;
              }
              if (key === "delete") {
                setMenuOpenId(null);
                onDeleteRow?.(row);
                return;
              }
            }}
          />
        </div>
      ),
    },
  ];
}
