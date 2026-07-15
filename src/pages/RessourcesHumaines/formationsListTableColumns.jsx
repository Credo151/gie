import React from "react";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import StatusPill from "../../components/ui/StatusPill";

const STATUT_TONE = {
  Terminé: "active",
  "En cours": "busy",
  "À venir": "inactive",
};

/**
 * Colonnes tableau — liste des formations (Développement).
 */
export function buildFormationsListTableColumns({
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
      key: "titre",
      header: "Titre de la formation",
      render: (row) => row.titre,
    },
    {
      key: "type",
      header: "Type",
      render: (row) => row.type,
    },
    {
      key: "departement",
      header: "Département",
      render: (row) => row.departement,
    },
    {
      key: "employesConcernes",
      header: "Employés concernés",
      align: "center",
      render: (row) => row.employesConcernes,
    },
    {
      key: "formateur",
      header: "Formateur",
      render: (row) => row.formateur,
    },
    {
      key: "dates",
      header: "Dates",
      render: (row) => row.dates,
    },
    {
      key: "statut",
      header: "Statut",
      align: "center",
      headerClassName: "formations-col-statut",
      cellClassName: "formations-col-statut",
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
      headerClassName: "formations-col-actions",
      cellClassName: "formations-col-actions",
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
                navigate?.(`/ressources-humaines/developpement/${row.id}`);
                return;
              }
              if (key === "edit") {
                setMenuOpenId(null);
                navigate?.(
                  `/ressources-humaines/developpement/${row.id}/modifier`,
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
