import React from "react";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import StatusPill from "../../components/ui/StatusPill";
import { COMPANY_TYPE_LABELS } from "../../constants/companyTypes";
import { countryDisplayLabel } from "../../utils/countryFlag";

const STATUS_LABEL = {
  pending: "En examen",
  approved: "Approuvée",
  rejected: "Refusée",
};

const STATUS_TONE = {
  pending: "busy",
  approved: "active",
  rejected: "inactive",
};

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function buildAdminDemandesTableColumns({
  menuOpenId,
  setMenuOpenId,
  onAction,
} = {}) {
  return [
    {
      key: "companyName",
      header: "Entreprise",
      headerClassName: "admin-col-entreprise",
      cellClassName: "admin-col-entreprise",
      render: (row) => (
        <div className="admin-company-name-cell">
          <span className="admin-company-avatar" aria-hidden>
            {String(row.companyName || "?").charAt(0).toUpperCase()}
          </span>
          <strong>{row.companyName}</strong>
        </div>
      ),
    },
    {
      key: "country",
      header: "Pays",
      render: (row) => countryDisplayLabel(row.country) || "—",
    },
    {
      key: "contactName",
      header: "À contacter",
      headerClassName: "admin-col-contact",
      cellClassName: "admin-col-contact",
      render: (row) => row.contactName || "—",
    },
    {
      key: "companyType",
      header: "Type",
      render: (row) => COMPANY_TYPE_LABELS[row.companyType] || "Autonome",
    },
    {
      key: "createdAt",
      header: "Soumis le",
      headerClassName: "admin-col-date",
      cellClassName: "admin-col-date",
      render: (row) => formatDate(row.createdAt),
    },
    {
      key: "status",
      header: "Statut",
      className: "admin-col-statut",
      render: (row) => (
        <StatusPill
          status={STATUS_LABEL[row.status] || row.status}
          tone={STATUS_TONE[row.status] || "neutral"}
        />
      ),
    },
    {
      key: "actions",
      header: "Action",
      align: "center",
      headerClassName: "categories-col-actions",
      cellClassName: "categories-col-actions admin-col-actions",
      render: (row) => (
        <div
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <RowActionsMenu
            variant="crm"
            open={menuOpenId === row.id}
            onOpenChange={(open) => setMenuOpenId?.(open ? row.id : null)}
            items={[{ key: "detail", label: "Examiner le dossier", icon: "eye" }]}
            onAction={(key) => {
              setMenuOpenId?.(null);
              onAction?.(key, row);
            }}
          />
        </div>
      ),
    },
  ];
}
