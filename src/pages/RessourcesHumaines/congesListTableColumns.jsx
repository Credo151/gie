import React from "react";
import ImagePreviewStub from "../../components/ui/ImagePreviewStub";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import StatusPill from "../../components/ui/StatusPill";

const STATUT_TONE = {
  Validé: "active",
  "En attente": "busy",
  Refusé: "inactive",
};

/**
 * Colonnes tableau — demandes de congé RH.
 */
export function buildCongesListTableColumns({
  menuOpenId,
  setMenuOpenId,
  navigate,
  onValidate,
}) {
  return [
    {
      key: "reference",
      header: "Référence",
      render: (row) => row.reference,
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
      key: "typeConge",
      header: "Type de congé",
      render: (row) => row.typeConge,
    },
    {
      key: "dateDebut",
      header: "Date de début",
      render: (row) => row.dateDebutLabel || row.dateDebut,
    },
    {
      key: "dateFin",
      header: "Date de fin",
      render: (row) => row.dateFinLabel || row.dateFin,
    },
    {
      key: "nbJours",
      header: "Nombre de jours",
      align: "center",
      headerClassName: "rh-conges-col-days",
      cellClassName: "rh-conges-col-days",
      render: (row) => row.nbJours,
    },
    {
      key: "statut",
      header: "Statut",
      align: "center",
      headerClassName: "rh-conges-col-statut",
      cellClassName: "rh-conges-col-statut",
      render: (row) => (
        <StatusPill status={row.statut} toneByStatus={STATUT_TONE} activeWhen="Validé" />
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "center",
      headerClassName: "rh-conges-col-actions",
      cellClassName: "rh-conges-col-actions",
      render: (row) => (
        <div className="rh-conges-row-actions">
          <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <RowActionsMenu
              variant="crm"
              open={menuOpenId === row.id}
              onOpenChange={(v) => setMenuOpenId(v ? row.id : null)}
              items={[
                { key: "view", label: "Voir détails", icon: "eye" },
                ...(row.statut === "En attente"
                  ? [{ key: "validate", label: "Valider / Refuser", icon: "refresh" }]
                  : []),
                { key: "edit", label: "Modifier", icon: "edit" },
                { key: "delete", label: "Supprimer", icon: "trash", danger: true },
              ]}
              onAction={(key) => {
                if (key === "view") {
                  setMenuOpenId(null);
                  navigate?.(`/ressources-humaines/conges/${row.id}`);
                  return;
                }
                if (key === "validate") {
                  setMenuOpenId(null);
                  onValidate?.(row);
                  return;
                }
                if (key === "edit") {
                  setMenuOpenId(null);
                  navigate?.(`/ressources-humaines/conges/${row.id}/modifier`);
                }
              }}
            />
          </div>
        </div>
      ),
    },
  ];
}
