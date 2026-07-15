import React from "react";
import ImagePreviewStub from "../../components/ui/ImagePreviewStub";
import RowActionsMenu from "../../components/ui/RowActionsMenu";

/**
 * Colonnes identiques à la liste des clients CRM (matricule, nom, entreprise, adresse tronquée, mail, téléphone, actions).
 * @param {object} opts
 * @param {string|number|null} opts.menuOpenId
 * @param {(id: string|number|null) => void} opts.setMenuOpenId
 * @param {import('react-router-dom').NavigateFunction} opts.navigate
 * @param {boolean} [opts.includeDelete=true]
 * @param {(row: object) => void} [opts.onDeleteRow] — si fourni avec includeDelete, appelé au clic Supprimer (ex. ouvrir modale)
 */
export function buildCrmClientsListTableColumns({
  menuOpenId,
  setMenuOpenId,
  navigate,
  includeDelete = true,
  onDeleteRow,
}) {
  const actionItems = [
    { key: "view", label: "Voir détails", icon: "eye" },
    { key: "edit", label: "Modifier", icon: "edit" },
    { key: "mail", label: "Envoyez un mail", icon: "mail" },
    { key: "sms", label: "Envoyez un SMS", icon: "sms" },
  ];
  if (includeDelete) {
    actionItems.push({ key: "delete", label: "Supprimer", icon: "trash", danger: true });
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
      key: "address",
      header: "Adresse",
      render: (row) => <span className="crm-liste-address-cell">{row.address}</span>,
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
                navigate(`/crm/clients/${row.id}`);
                return;
              }
              if (key === "edit") {
                setMenuOpenId(null);
                navigate(`/crm/clients/${row.id}/modifier`);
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
