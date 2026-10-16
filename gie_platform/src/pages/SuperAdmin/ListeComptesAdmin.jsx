import React, { useEffect, useMemo, useState } from "react";
import { ADMIN_BASE } from "../../constants/routes";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import { getCompanyAccounts } from "../../services/adminPlatformService";
import { buildAdminAccountsTableColumns } from "./adminAccountsTableColumns";

const ROLE_OPTIONS = [
  { value: "", label: "Tous les rôles" },
  { value: "company_admin", label: "Administrateur" },
  { value: "admin", label: "Administrateur (legacy)" },
  { value: "rh_manager", label: "Gestionnaire RH" },
];

export default function ListeComptesAdmin() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [recherche, setRecherche] = useState("");
  const [filtreRole, setFiltreRole] = useState("");

  useEffect(() => {
    getCompanyAccounts()
      .then((data) => setItems(Array.isArray(data) ? data : []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    let list = items;
    const q = recherche.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (a) =>
          a.fullName?.toLowerCase().includes(q) ||
          a.username?.toLowerCase().includes(q) ||
          a.email?.toLowerCase().includes(q) ||
          a.companyName?.toLowerCase().includes(q),
      );
    }
    if (filtreRole) {
      list = list.filter((a) => a.role === filtreRole);
    }
    return list;
  }, [items, recherche, filtreRole]);

  const columns = useMemo(() => buildAdminAccountsTableColumns(), []);

  return (
    <div className="admin-page admin-liste-comptes">
      <ListPageHeader
        className="admin-page-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "Administration GIE", to: ADMIN_BASE },
              { label: "Comptes", current: true },
            ]}
          />
        }
        title="Comptes entreprises"
      />

      <div className="admin-filters">
        <label className="admin-filter admin-filter--wide">
          <span>Recherche</span>
          <input
            type="search"
            className="crm-input"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Nom, e-mail ou entreprise…"
          />
        </label>
        <label className="admin-filter">
          <span>Rôle</span>
          <select
            className="crm-select"
            value={filtreRole}
            onChange={(e) => setFiltreRole(e.target.value)}
          >
            {ROLE_OPTIONS.map((opt) => (
              <option key={opt.value || "all"} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {loading ? (
        <p className="admin-loading">Chargement…</p>
      ) : filtered.length === 0 ? (
        <div className="admin-empty-state">
          <p>Aucun compte ne correspond à votre recherche.</p>
        </div>
      ) : (
        <ZebraDataTable
          columns={columns}
          rows={filtered}
          getRowKey={(row) => row.id}
        />
      )}
    </div>
  );
}
