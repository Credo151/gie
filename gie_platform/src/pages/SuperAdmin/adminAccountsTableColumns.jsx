import React from "react";
import { Link } from "react-router-dom";
import { ADMIN_BASE } from "../../constants/routes";
import StatusPill from "../../components/ui/StatusPill";

const ROLE_LABELS = {
  company_admin: "Administrateur",
  admin: "Administrateur",
  rh_manager: "Gestionnaire RH",
};

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function buildAdminAccountsTableColumns({ hideCompany = false } = {}) {
  const columns = [
    {
      key: "fullName",
      header: "Utilisateur",
      render: (row) => (
        <div>
          <strong>{row.fullName || row.username}</strong>
          <span className="admin-company-slug">{row.email || row.username}</span>
        </div>
      ),
    },
    {
      key: "role",
      header: "Rôle",
      render: (row) => ROLE_LABELS[row.role] || row.role,
    },
  ];

  if (!hideCompany) {
    columns.push(
      {
        key: "companyName",
        header: "Entreprise",
        render: (row) =>
          row.companyId ? (
            <Link to={`${ADMIN_BASE}/entreprises/${row.companyId}`}>
              {row.companyName}
            </Link>
          ) : (
            row.companyName || "—"
          ),
      },
      {
        key: "companyStatus",
        header: "Statut entreprise",
        className: "admin-col-statut",
        render: (row) =>
          row.companyStatus ? (
            <StatusPill
              status={row.companyStatus === "active" ? "Active" : "Suspendue"}
              tone={row.companyStatus === "active" ? "active" : "inactive"}
            />
          ) : (
            "—"
          ),
      },
    );
  }

  columns.push({
    key: "createdAt",
    header: "Créé le",
    render: (row) => formatDate(row.createdAt),
  });

  return columns;
}
