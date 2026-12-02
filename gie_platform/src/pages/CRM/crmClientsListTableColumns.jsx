import React from "react";
import ImagePreviewStub from "../../components/ui/ImagePreviewStub";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import { getGroupLabelBySlug } from "../../services/crmClientGroupsService";

/**
 * Colonnes liste clients CRM.
 */
export function buildCrmClientsListTableColumns({
  menuOpenId,
  setMenuOpenId,
  navigate,
  includeDelete = true,
  onDeleteRow,
  deleteLabel = "Supprimer",
}) {
  const actionItems = [
    { key: "view", label: "Voir détails", icon: "eye" },
    { key: "edit", label: "Modifier", icon: "edit" },
    { key: "mail", label: "Envoyez un mail", icon: "mail" },
    { key: "sms", label: "Envoyez un SMS", icon: "sms" },
  ];
  if (includeDelete) {
    actionItems.push({
      key: "delete",
      label: deleteLabel,
      icon: "trash",
      danger: true,
    });
  }

  return [
    {
      key: "matricule",
      header: "Matricule / ID",
      render: (row) => row.matricule,
    },
    {
      key: "fullName",
      header: "Nom & Prénom",
      render: (row) => (
        <div className="crm-name-cell">
          <ImagePreviewStub name={row.fullName} src={row.avatarUrl} className="crm-client-avatar" />
          <span>{row.fullName}</span>
        </div>
      ),
    },
    {
      key: "entreprise",
      header: "Entreprise",
      render: (row) => (row.entreprise ? row.entreprise : "—"),
    },
    {
      key: "groupe",
      header: "Groupe",
      render: (row) => {
        const label =
          row.groupeLabel || getGroupLabelBySlug(row.groupeSlug) || "";
        return label || "—";
      },
    },
    {
      key: "address",
      header: "Adresse",
      render: (row) => (
        <span className="crm-liste-address-cell" title={row.address || undefined}>
          {row.address || "—"}
        </span>
      ),
    },
    { key: "email", header: "Adresse mail", render: (row) => row.email },
    {
      key: "phone",
      header: "Téléphone",
      align: "right",
      render: (row) => row.phone,
    },
    {
      key: "actions",
      header: "Actions",
      align: "center",
      headerClassName: "categories-col-actions",
      cellClassName: "categories-col-actions",
      render: (row) => (
        <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          <RowActionsMenu
            variant="crm"
            open={menuOpenId === row.id}
            onOpenChange={(v) => setMenuOpenId(v ? row.id : null)}
            items={actionItems}
            onAction={(key) => {
              if (key === "delete") {
                setMenuOpenId(null);
                if (onDeleteRow) onDeleteRow(row);
                return;
              }
              if (key === "view") {
                navigate(`/admin/crm/clients/${row.id}`);
                return;
              }
              if (key === "edit") {
                setMenuOpenId(null);
                navigate(`/admin/crm/clients/${row.id}/modifier`);
                return;
              }
              if (key === "mail") {
                window.location.href = `mailto:${encodeURIComponent(row.email)}`;
                return;
              }
              if (key === "sms") {
                window.alert(`SMS (à brancher) : ${row.phone}`);
              }
            }}
          />
        </div>
      ),
    },
  ];
}
