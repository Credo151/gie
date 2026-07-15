import React from "react";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import StatusPill from "../../components/ui/StatusPill";

const STATUT_TONE = {
  Actif: "active",
  Inactif: "inactive",
};

/**
 * Colonnes tableau — liste des départements RH.
 */
export function buildDepartementsListTableColumns({
  menuOpenId,
  setMenuOpenId,
  navigate,
  onDeleteRow,
  onToggleStatus,
}) {
  return [
    {
      key: "code",
      header: "Code département",
      render: (row) => row.code,
    },
    {
      key: "nom",
      header: "Nom du département",
      render: (row) => row.nom,
    },
    {
      key: "responsable",
      header: "Responsable",
      render: (row) => row.responsableName || "—",
    },
    {
      key: "nbEmployes",
      header: "Nombre d'employés",
      align: "center",
      headerClassName: "rh-dept-col-count",
      cellClassName: "rh-dept-col-count",
      render: (row) => row.nbEmployes ?? 0,
    },
    {
      key: "statut",
      header: "Statut",
      align: "center",
      headerClassName: "rh-dept-col-statut",
      cellClassName: "rh-dept-col-statut",
      render: (row) => (
        <StatusPill
          status={row.statut}
          toneByStatus={STATUT_TONE}
          activeWhen="Actif"
        />
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "center",
      headerClassName: "categories-col-actions",
      cellClassName: "categories-col-actions",
      render: (row) => (
        <div
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <RowActionsMenu
            variant="crm"
            open={menuOpenId === row.id}
            onOpenChange={(v) => setMenuOpenId(v ? row.id : null)}
            items={[
              { key: "view", label: "Voir détails", icon: "eye" },
              { key: "edit", label: "Modifier", icon: "edit" },
              row.statut === "Actif"
                ? { key: "toggleStatus", label: "Inactif", icon: "refresh" }
                : row.statut === "Inactif"
                  ? { key: "toggleStatus", label: "Actif", icon: "refresh" }
                  : null,
              {
                key: "delete",
                label: "Supprimer",
                icon: "trash",
                danger: true,
              },
            ].filter(Boolean)}
            onAction={(key) => {
              if (key === "view") {
                setMenuOpenId(null);
                navigate?.(`/ressources-humaines/departements/${row.id}`);
                return;
              }
              if (key === "edit") {
                setMenuOpenId(null);
                navigate?.(
                  `/ressources-humaines/departements/${row.id}/modifier`,
                );
                return;
              }
              if (key === "toggleStatus") {
                setMenuOpenId(null);
                onToggleStatus?.(row);
                return;
              }
              if (key === "delete") {
                setMenuOpenId(null);
                onDeleteRow?.(row);
              }
            }}
          />
        </div>
      ),
    },
  ];
}
