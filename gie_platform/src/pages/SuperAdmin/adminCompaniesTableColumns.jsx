import React from "react";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import { COMPANY_TYPE_LABELS } from "../../constants/companyTypes";
import StatusPill from "../../components/ui/StatusPill";

export function buildAdminCompaniesTableColumns({
  menuOpenId,
  setMenuOpenId,
  onAction,
  canDelete = true,
} = {}) {
  return [
    {
      key: "name",
      header: "Entreprise",
      headerClassName: "admin-col-entreprise",
      cellClassName: "admin-col-entreprise",
      render: (row) => (
        <div className="admin-company-name-cell">
          <span className="admin-company-avatar" aria-hidden>
            {String(row.name || "?").charAt(0).toUpperCase()}
          </span>
          <strong>{row.name}</strong>
        </div>
      ),
    },
    {
      key: "companyType",
      header: "Type",
      render: (row) => (
        <span
          className={`admin-company-type admin-company-type--${row.companyType || "standalone"}`}
        >
          {COMPANY_TYPE_LABELS[row.companyType] || "Autonome"}
          {row.subsidiariesCount > 0 ? (
            <span className="admin-company-type__count">
              {row.subsidiariesCount} filiale
              {row.subsidiariesCount > 1 ? "s" : ""}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: "status",
      header: "Statut",
      className: "admin-col-statut",
      render: (row) => (
        <StatusPill
          status={row.status === "active" ? "Active" : "Suspendue"}
          tone={row.status === "active" ? "active" : "inactive"}
        />
      ),
    },
    {
      key: "employesCount",
      header: "Employés",
      render: (row) => row.employesCount ?? 0,
    },
    {
      key: "usersCount",
      header: "Comptes",
      render: (row) => row.usersCount ?? 0,
    },
    {
      key: "modules",
      header: "Modules",
      render: (row) =>
        (row.modules || []).filter((m) => m.enabled).length,
    },
    {
      key: "actions",
      header: "Actions",
      align: "center",
      headerClassName: "categories-col-actions",
      cellClassName: "categories-col-actions admin-col-actions",
      render: (row) => {
        const isActive = row.status === "active";
        return (
          <div
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <RowActionsMenu
              variant="crm"
              open={menuOpenId === row.id}
              onOpenChange={(open) =>
                setMenuOpenId?.(open ? row.id : null)
              }
              items={[
                { key: "detail", label: "Détails", icon: "eye" },
                isActive
                  ? {
                      key: "suspend",
                      label: "Suspendre",
                      icon: "refresh",
                    }
                  : {
                      key: "activate",
                      label: "Activer",
                      icon: "refresh",
                    },
                ...(canDelete
                  ? [
                      {
                        key: "delete",
                        label: "Supprimer",
                        icon: "trash",
                        danger: true,
                      },
                    ]
                  : []),
              ]}
              onAction={(key) => {
                setMenuOpenId?.(null);
                onAction?.(key, row);
              }}
            />
          </div>
        );
      },
    },
  ];
}
