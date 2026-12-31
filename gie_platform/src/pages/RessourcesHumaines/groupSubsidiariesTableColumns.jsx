import React from "react";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import StatusPill from "../../components/ui/StatusPill";
import {
  COMPANY_TYPE_LABELS,
  HOLDING,
  MOTHER,
  SUBSIDIARY,
} from "../../constants/companyTypes";
import { countryDisplayLabel } from "../../utils/countryFlag";

function typeLabel(row) {
  const key = row.companyType || row.company_type || SUBSIDIARY;
  if (key === HOLDING) return COMPANY_TYPE_LABELS[HOLDING];
  if (key === MOTHER) return COMPANY_TYPE_LABELS[MOTHER];
  return COMPANY_TYPE_LABELS[SUBSIDIARY];
}

function isMotherRow(row) {
  return (row.companyType || row.company_type) === MOTHER;
}

/** État de la société Quitus d'une mère / filiale. */
export function quitusEntityState(row) {
  if (row?.quitusArchivedAt) {
    return { label: "Supprimée côté Quitus", tone: "inactive", archived: true };
  }
  if (row?.quitusSocieteId) return { label: "Relié", tone: "active" };
  if (row?.withQuitus) return { label: "En attente", tone: "busy" };
  return { label: "—", tone: null };
}

const PAYS_COUVERTS_VISIBLES = 4;

function formatPaysCouverts(value, max = PAYS_COUVERTS_VISIBLES) {
  const pays = String(value || "")
    .split(",")
    .map((p) => countryDisplayLabel(p.trim()) || p.trim())
    .filter(Boolean);
  if (!pays.length) return { label: "—", title: "" };
  if (pays.length <= max) return { label: pays.join(", "), title: "" };
  return {
    label: `${pays.slice(0, max).join(", ")}…`,
    title: pays.join(", "),
  };
}

/**
 * Menus RH vue groupe (sans Suspendre / Supprimer — réservés à Paramètres).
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
            render: (row) => {
              const { label, title } = formatPaysCouverts(row.country);
              return title ? <span title={title}>{label}</span> : label;
            },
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
            render: (row) => countryDisplayLabel(row.country) || "—",
          },
        ]),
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
      key: "quitus",
      header: "Quitus",
      align: "center",
      render: (row) => {
        const { label, tone } = quitusEntityState(row);
        if (!tone) return label;
        return (
          <span
            title={
              row.quitusArchivedAt
                ? "Société supprimée dans Quitus : offre Quitus et Finances retirées"
                : row.quitusSocieteId
                  ? `Société Quitus ${row.quitusSocieteId}`
                  : "Société Quitus pas encore créée"
            }
          >
            <StatusPill status={label} tone={tone} />
          </span>
        );
      },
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
              items={
                mere
                  ? [
                      {
                        key: "filiales",
                        label: "Voir filiales",
                        icon: "eye",
                      },
                      {
                        key: "fiche",
                        label: "Fiche entreprise",
                      },
                    ]
                  : [
                      {
                        key: "detail",
                        label: "Voir détails",
                        icon: "eye",
                      },
                      ...(isActive
                        ? [
                            {
                              key: "employees",
                              label: "Employés filiale",
                            },
                            {
                              key: "conges",
                              label: "Congés filiale",
                            },
                          ]
                        : []),
                    ]
              }
              onAction={(key) => onAction(key, row)}
            />
          </div>
        );
      },
    },
  ];
}
