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

  const clip = (value) => {
    const text = String(value || "").trim();
    return (
      <span className="crm-liste-clip" title={text || undefined}>
        {text || "—"}
      </span>
    );
  };

  return [
    {
      key: "matricule",
      header: "Matricule / ID",
      render: (row) => clip(row.matricule),
    },
    {
      key: "fullName",
      header: "Nom & Prénom",
      render: (row) => (
        <div className="crm-name-cell">
          <ImagePreviewStub name={row.fullName} src={row.avatarUrl} className="crm-client-avatar" />
          <span title={row.fullName || undefined}>{row.fullName}</span>
        </div>
      ),
    },
    {
      key: "entreprise",
      header: "Entreprise",
      render: (row) => clip(row.entreprise),
    },
    {
      key: "groupe",
      header: "Groupe",
      render: (row) =>
        clip(row.groupeLabel || getGroupLabelBySlug(row.groupeSlug) || ""),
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
    { key: "email", header: "Adresse mail", render: (row) => clip(row.email) },
    {
      key: "phone",
      header: "Téléphone",
      render: (row) => clip(row.phone),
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
                setMenuOpenId(null);
                if (!row.email) {
                  window.alert("Ce client n'a pas d'adresse e-mail.");
                  return;
                }
                window.location.href = `mailto:${encodeURIComponent(row.email)}`;
                return;
              }
              if (key === "sms") {
                setMenuOpenId(null);
                const tel = String(row.phone || "").replace(/[^\d+]/g, "");
                if (!tel) {
                  window.alert("Ce client n'a pas de numéro de téléphone.");
                  return;
                }
                window.location.href = `sms:${tel}`;
              }
            }}
          />
        </div>
      ),
    },
  ];
}
