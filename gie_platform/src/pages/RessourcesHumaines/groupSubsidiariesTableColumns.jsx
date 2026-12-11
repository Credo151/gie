import React from "react";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import StatusPill from "../../components/ui/StatusPill";

export function buildGroupSubsidiariesTableColumns({
  menuOpenId,
  setMenuOpenId,
  onAction,
}) {
  return [
    {
      key: "name",
      header: "Filiale",
      render: (row) => (
        <div className="rh-group-name-cell">
          <span className="rh-group-name-cell__avatar" aria-hidden>
            {String(row.name || "?").charAt(0).toUpperCase()}
          </span>
          <div>
            <strong>{row.name}</strong>
            <span className="rh-group-name-cell__slug">{row.slug}</span>
          </div>
        </div>
      ),
    },
    {
      key: "country",
      header: "Pays",
      render: (row) => row.country || "—",
    },
    {
      key: "employesCount",
      header: "Employés",
      align: "center",
      render: (row) => row.employesCount ?? 0,
    },
    {
      key: "usersCount",
      header: "Comptes",
      align: "center",
      render: (row) => row.usersCount ?? 0,
    },
    {
      key: "status",
      header: "Statut",
      align: "center",
      render: (row) => (
        <StatusPill
          status={row.status === "active" ? "Active" : "Suspendue"}
          tone={row.status === "active" ? "active" : "inactive"}
        />
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "center",
      headerClassName: "categories-col-actions",
      cellClassName: "categories-col-actions",
      render: (row) => {
        const isActive = row.status === "active";
        return (
          <div onClick={(e) => e.stopPropagation()}>
            <RowActionsMenu
              open={menuOpenId === row.id}
              onOpenChange={(open) => setMenuOpenId(open ? row.id : null)}
              items={[
                { key: "detail", label: "Voir détails", icon: "eye" },
                ...(isActive
                  ? [
                      { key: "employees", label: "Employés de la filiale" },
                      { key: "conges", label: "Congés de la filiale" },
                    ]
                  : []),
                isActive
                  ? {
                      key: "suspend",
                      label: "Suspendre",
                      icon: "ban",
                      danger: true,
                    }
                  : {
                      key: "reactivate",
                      label: "Réactiver",
                      icon: "refresh",
                    },
                {
                  key: "delete",
                  label: "Supprimer",
                  icon: "trash",
                  danger: true,
                },
              ]}
              onAction={(key) => onAction(key, row)}
            />
          </div>
        );
      },
    },
  ];
}
