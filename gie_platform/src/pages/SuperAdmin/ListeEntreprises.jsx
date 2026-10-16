import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ADMIN_BASE } from "../../constants/routes";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import PlusIcon from "../../components/icons/PlusIcon";
import {
  deleteCompany,
  getCompanies,
  updateCompanyStatus,
} from "../../services/companiesService";
import { buildAdminCompaniesTableColumns } from "./adminCompaniesTableColumns";
import authService from "../../services/authService";
import { isStrictSuperAdmin } from "../../utils/authRedirect";

export default function ListeEntreprises() {
  const navigate = useNavigate();
  const canManage = isStrictSuperAdmin(authService.getUser());
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("");
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [actionError, setActionError] = useState("");

  const reload = useCallback(() => {
    setLoading(true);
    getCompanies({ topLevel: true })
      .then((data) => setItems(Array.isArray(data) ? data : []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const filtered = useMemo(() => {
    let list = items;
    const q = recherche.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) =>
          c.name?.toLowerCase().includes(q) ||
          c.slug?.toLowerCase().includes(q),
      );
    }
    if (filtreStatut) {
      list = list.filter((c) => c.status === filtreStatut);
    }
    return list;
  }, [items, recherche, filtreStatut]);

  const handleAction = useCallback(
    async (key, row) => {
      setActionError("");
      if (key === "detail") {
        navigate(`${ADMIN_BASE}/entreprises/${row.id}`);
        return;
      }
      if (key === "activate" || key === "suspend") {
        const next = key === "activate" ? "active" : "suspended";
        try {
          const updated = await updateCompanyStatus(row.id, next);
          setItems((prev) =>
            prev.map((c) => (String(c.id) === String(row.id) ? updated : c)),
          );
        } catch (err) {
          setActionError(err.message || "Impossible de mettre à jour le statut.");
        }
        return;
      }
      if (key === "delete") {
        if (!canManage) {
          setActionError("Suppression réservée au super-administrateur.");
          return;
        }
        setPendingDelete(row);
      }
    },
    [navigate, canManage],
  );

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    try {
      await deleteCompany(pendingDelete.id);
      setItems((prev) =>
        prev.filter((c) => String(c.id) !== String(pendingDelete.id)),
      );
      setPendingDelete(null);
    } catch (err) {
      setActionError(err.message || "Suppression impossible.");
      setPendingDelete(null);
    }
  };

  const columns = useMemo(
    () =>
      buildAdminCompaniesTableColumns({
        menuOpenId,
        setMenuOpenId,
        onAction: handleAction,
        canDelete: canManage,
      }),
    [menuOpenId, handleAction, canManage],
  );

  return (
    <div className="admin-page admin-liste-entreprises">
      <ListPageHeader
        className="admin-page-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "Administration GIE", to: ADMIN_BASE },
              { label: "Entreprises", current: true },
            ]}
          />
        }
        title="Liste des entreprises"
        actions={
          canManage ? (
            <Link
              to={`${ADMIN_BASE}/entreprises/nouvelle`}
              className="btn-primary"
            >
              <PlusIcon />
              <span> Nouvelle entreprise </span>
            </Link>
          ) : null
        }
      />

      <div className="admin-filters">
        <label className="admin-filter admin-filter--wide">
          <span>Recherche</span>
          <input
            type="search"
            className="crm-input"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Nom ou identifiant…"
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
            <option value="active">Active</option>
            <option value="suspended">Suspendue</option>
          </select>
        </label>
      </div>

      {actionError ? (
        <p className="admin-inline-error" role="alert">
          {actionError}
        </p>
      ) : null}

      {loading ? (
        <p className="admin-loading">Chargement…</p>
      ) : filtered.length === 0 ? (
        <div className="admin-empty-state">
          <p>Aucune entreprise ne correspond à votre recherche.</p>
        </div>
      ) : (
        <ZebraDataTable
          columns={columns}
          rows={filtered}
          getRowKey={(row) => row.id}
          onRowClick={(row) => navigate(`${ADMIN_BASE}/entreprises/${row.id}`)}
        />
      )}

      <ConfirmDangerModal
        open={Boolean(pendingDelete)}
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        title="Supprimer cette entreprise ?"
        message={
          pendingDelete
            ? `L’entreprise « ${pendingDelete.name} » sera retirée de la plateforme. Les accès associés seront bloqués.`
            : ""
        }
        confirmLabel="Supprimer"
      />
    </div>
  );
}
