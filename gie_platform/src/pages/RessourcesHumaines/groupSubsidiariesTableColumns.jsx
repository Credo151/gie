import React from "react";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import StatusPill from "../../components/ui/StatusPill";
import {
  COMPANY_TYPE_LABELS,
  HOLDING,
  MOTHER,
  SUBSIDIARY,
} from "../../constants/companyTypes";

function typeLabel(row) {
  const key = row.companyType || row.company_type || SUBSIDIARY;
  if (key === HOLDING) return COMPANY_TYPE_LABELS[HOLDING];
  if (key === MOTHER) return COMPANY_TYPE_LABELS[MOTHER];
  return COMPANY_TYPE_LABELS[SUBSIDIARY];
}

function isMotherRow(row) {
  return (row.companyType || row.company_type) === MOTHER;
}

/**
 * @param {{ menuOpenId: unknown, setMenuOpenId: Function, onAction: Function, mode?: 'mothers'|'subsidiaries' }} opts
 */
export function buildGroupSubsidiariesTableColumns({
  menuOpenId,
  setMenuOpenId,
  onAction,
  mode = "subsidiaries",
}) {
  const mothersMode = mode === "mothers";

  return [
    {
      key: "name",
      header: mothersMode ? "Entreprise mère" : "Nom entreprise",
      render: (row) => (
        <div className="rh-group-name-cell">
          <span className="rh-group-name-cell__avatar" aria-hidden>
            {String(row.name || "?").charAt(0).toUpperCase()}
          </span>
          <div>
            <strong>{row.name}</strong>
            {row.slug ? (
              <span className="rh-group-name-cell__slug">{row.slug}</span>
            ) : null}
          </div>
        </div>
      ),
    },
    ...(mothersMode
      ? [
          {
            key: "filialesCount",
            header: "Filiales",
            align: "center",
            render: (row) => row.filialesCount ?? 0,
          },
          {
            key: "country",
            header: "Pays couverts",
            render: (row) => row.country || "—",
          },
        ]
      : [
          {
            key: "type",
            header: "Type",
            render: (row) => (
              <span className="rh-group-type-pill">{typeLabel(row)}</span>
            ),
          },
          {
            key: "country",
            header: "Pays",
            render: (row) => row.country || "—",
          },
        ]),
    {
      key: "employesCount",
      header: mothersMode ? "Employés (filiales)" : "Employés",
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
        const mere = isMotherRow(row);
        return (
          <div onClick={(e) => e.stopPropagation()}>
            <RowActionsMenu
              open={menuOpenId === row.id}
              onOpenChange={(open) => setMenuOpenId(open ? row.id : null)}
              items={[
                mere
                  ? {
                      key: "filiales",
                      label: "Voir filiales",
                      icon: "eye",
                    }
                  : {
                      key: "detail",
                      label: "Voir détails",
                      icon: "eye",
                    },
                ...(mere
                  ? [{ key: "fiche", label: "Fiche entreprise mère" }]
                  : []),
                ...(isActive && !mere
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
