import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ADMIN_BASE } from "../../constants/routes";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import { getApplications } from "../../services/applicationsService";
import { buildAdminDemandesTableColumns } from "./adminDemandesTableColumns";

export default function ListeDemandes() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("pending");
  const [menuOpenId, setMenuOpenId] = useState(null);

  const reload = useCallback(() => {
    setLoading(true);
    getApplications()
      .then((data) => setItems(Array.isArray(data) ? data : []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const filtered = useMemo(() => {
    let list = items;
    if (filtreStatut) {
      list = list.filter((row) => row.status === filtreStatut);
    }
    const q = recherche.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (row) =>
          row.companyName?.toLowerCase().includes(q) ||
          row.contactName?.toLowerCase().includes(q) ||
          row.contactEmail?.toLowerCase().includes(q),
      );
    }
    return list;
  }, [items, recherche, filtreStatut]);

  const columns = useMemo(
    () =>
      buildAdminDemandesTableColumns({
        menuOpenId,
        setMenuOpenId,
        onAction: (key, row) => {
          if (key === "detail") {
            navigate(`${ADMIN_BASE}/demandes/${row.id}`);
          }
        },
      }),
    [menuOpenId, navigate],
  );

  return (
    <div className="admin-page admin-liste-demandes">
      <ListPageHeader
        className="admin-page-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "Administration GIE", to: ADMIN_BASE },
              { label: "Demandes", current: true },
            ]}
          />
        }
        title="Demandes d'inscription"
      />

      <div className="admin-filters">
        <label className="admin-filter admin-filter--wide">
          <span>Recherche</span>
          <input
            type="search"
            className="crm-input"
            placeholder="Entreprise ou contact"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
          />
        </label>
        <label className="admin-filter">
          <span>Statut</span>
          <select
            className="crm-select"
            value={filtreStatut}
            onChange={(e) => setFiltreStatut(e.target.value)}
          >
            <option value="">Tous les statuts</option>
            <option value="pending">En examen</option>
            <option value="approved">Approuvées</option>
            <option value="rejected">Refusées</option>
          </select>
        </label>
      </div>

      {loading ? (
        <p className="admin-loading">Chargement…</p>
      ) : filtered.length === 0 ? (
        <p className="admin-empty-state">Aucun dossier pour ce filtre.</p>
      ) : (
        <ZebraDataTable
          columns={columns}
          rows={filtered}
          getRowKey={(row) => row.id}
          onRowClick={(row) => navigate(`${ADMIN_BASE}/demandes/${row.id}`)}
        />
      )}
    </div>
  );
}
