import React from "react";
import { ScrollText, Shield } from "lucide-react";
import ImagePreviewStub from "../../components/ui/ImagePreviewStub";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import StatusPill from "../../components/ui/StatusPill";

const STATUT_TONE = {
  Actif: "active",
  Inactif: "inactive",
  "En congé": "busy",
  Suspendu: "neutral",
};

/**
 * Colonnes tableau — liste des employés RH.
 */
export function buildEmployesListTableColumns({
  menuOpenId,
  setMenuOpenId,
  navigate,
  onDeleteRow,
  onToggleStatus,
  onPermissions,
  onActivity,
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
      key: "poste",
      header: "Poste occupé",
      render: (row) => row.poste,
    },
    {
      key: "departement",
      header: "Département",
      render: (row) => row.departement,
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
      headerClassName: "rh-employes-col-statut",
      cellClassName: "rh-employes-col-statut",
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
              onPermissions
                ? {
                    key: "permissions",
                    label: "Permissions",
                    icon: <Shield size={18} aria-hidden />,
                  }
                : null,
              onActivity
                ? {
                    key: "activity",
                    label: "Activity logs",
                    icon: <ScrollText size={18} aria-hidden />,
                  }
                : null,
              onToggleStatus
                ? row.statut === "Actif"
                  ? { key: "toggleStatus", label: "Inactif", icon: "refresh" }
                  : row.statut === "Inactif"
                    ? { key: "toggleStatus", label: "Actif", icon: "refresh" }
                    : null
                : null,
              onDeleteRow
                ? {
                    key: "delete",
                    label: "Supprimer",
                    icon: "trash",
                    danger: true,
                  }
                : null,
            ].filter(Boolean)}
            onAction={(key) => {
              if (key === "view") {
                setMenuOpenId(null);
                navigate?.(`/admin/rh/employes/${row.id}`);
                return;
              }
              if (key === "edit") {
                setMenuOpenId(null);
                navigate?.(`/admin/rh/employes/${row.id}/modifier`);
                return;
              }
              if (key === "permissions") {
                setMenuOpenId(null);
                onPermissions?.(row);
                return;
              }
              if (key === "activity") {
                setMenuOpenId(null);
                onActivity?.(row);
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
