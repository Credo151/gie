import React from "react";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import StatusPill from "../../components/ui/StatusPill";

const STATUT_TONE = {
  Actif: "active",
  Inactif: "inactive",
};

export function buildRecrutementListTableColumns({
  menuOpenId,
  setMenuOpenId,
  navigate,
  onToggleStatus,
}) {
  return [
    { key: "reference", header: "Référence", render: (row) => row.reference },
    {
      key: "titrePoste",
      header: "Titre du poste",
      render: (row) => row.titrePoste,
    },
    {
      key: "departement",
      header: "Département",
      render: (row) => row.departement,
    },
    {
      key: "typeContrat",
      header: "Type de contrat",
      render: (row) => row.typeContrat,
    },
    { key: "lieu", header: "Lieu", render: (row) => row.lieu },
    {
      key: "nbCandidats",
      header: "Candidats",
      align: "center",
      headerClassName: "rh-recrut-col-candidats",
      cellClassName: "rh-recrut-col-candidats",
      render: (row) => row.nbCandidats ?? 0,
    },
    {
      key: "statut",
      header: "Statut",
      align: "center",
      headerClassName: "rh-recrut-col-statut",
      cellClassName: "rh-recrut-col-statut",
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
      headerClassName: "rh-recrut-col-actions",
      cellClassName: "rh-recrut-col-actions",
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
              setMenuOpenId(null);
              if (key === "view")
                navigate?.(`/ressources-humaines/recrutement/${row.id}`);
              if (key === "edit")
                navigate?.(
                  `/ressources-humaines/recrutement/${row.id}/modifier`,
                );
              if (key === "toggleStatus") onToggleStatus?.(row);
              if (key === "delete")
                window.alert("Suppression offre (à brancher).");
            }}
          />
        </div>
      ),
    },
  ];
}
