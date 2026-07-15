import React from "react";
import ImagePreviewStub from "../../components/ui/ImagePreviewStub";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import StatusPill from "../../components/ui/StatusPill";

const STATUT_TONE = {
  Actif: "active",
  Inactif: "inactive",
  "En congé": "busy",
};

/**
 * Colonnes tableau employés — détail département (maquette Figma).
 */
export function buildDeptDetailEmployesTableColumns({
  menuOpenId,
  setMenuOpenId,
  navigate,
}) {
  return [
    {
      key: "nom",
      header: "Nom",
      render: (row) => (
        <div className="rh-dept-emp-name-cell">
          <ImagePreviewStub
            name={row.fullName}
            src={row.avatarUrl}
            className="rh-dept-emp-avatar"
          />
          <span>{row.fullName}</span>
        </div>
      ),
    },
    {
      key: "poste",
      header: "Poste",
      render: (row) => row.poste,
    },
    {
      key: "contrat",
      header: "Type de contrat",
      render: (row) => row.contrat,
    },
    {
      key: "statut",
      header: "Statut",
      align: "center",
      headerClassName: "rh-dept-emp-col-statut",
      cellClassName: "rh-dept-emp-col-statut",
      render: (row) => (
        <StatusPill status={row.statut} toneByStatus={STATUT_TONE} activeWhen="Actif" />
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "center",
      headerClassName: "rh-dept-emp-col-actions",
      cellClassName: "rh-dept-emp-col-actions",
      render: (row) => (
        <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          <RowActionsMenu
            variant="crm"
            open={menuOpenId === row.id}
            onOpenChange={(v) => setMenuOpenId(v ? row.id : null)}
            items={[
              { key: "view", label: "Voir détails", icon: "eye" },
              { key: "edit", label: "Modifier", icon: "edit" },
            ]}
            onAction={(key) => {
              if (key === "view") {
                setMenuOpenId(null);
                navigate?.(`/ressources-humaines/employes/${row.id}`);
              }
            }}
          />
        </div>
      ),
    },
  ];
}
