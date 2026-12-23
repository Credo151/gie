import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import authService from "../../services/authService";
import { getCongesForEmploye } from "../../services/congesService";
import { computeCongesSummary } from "../../services/congesSolde";
import { getActiveLeaveTypes } from "../../services/leaveTypesService";
import LeaveBalancesList from "../../components/features/ressources-humaines/LeaveBalancesList";
import DashboardKpi from "../../components/features/dashboard/DashboardKpi";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import { buildEmployeeCongesTableColumns } from "./employeeCongesTableColumns";

export default function MesCongesRh() {
  const navigate = useNavigate();
  const user = authService.getUser();
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    remaining: 0,
    pending: 0,
    used: 0,
    total: 0,
    reserved: 0,
    balances: [],
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.employeeId) {
      setLoading(false);
      return;
    }

    Promise.all([
      getCongesForEmploye(user.employeeId),
      getActiveLeaveTypes().catch(() => []),
    ])
      .then(([list, types]) => {
        setItems(list);
        setSummary(computeCongesSummary(list, user.employeeId, types));
      })
      .finally(() => setLoading(false));
  }, [user?.employeeId]);

  const columns = useMemo(() => buildEmployeeCongesTableColumns(), []);

  const openDetail = useCallback(
    (row) => navigate(`/mon-espace/conges/${row.id}`),
    [navigate],
  );

  const kpis = [
    {
      id: "employees",
      title: "Solde restant",
      value: String(summary.remaining ?? 0),
      subtitle: `Sur ${summary.total ?? 0} jours en ${summary.year ?? new Date().getFullYear()}`,
    },
    {
      id: "projets",
      title: "En attente",
      value: String(summary.reserved ?? 0),
      subtitle:
        summary.pending > 0
          ? `${summary.pending} demande${summary.pending > 1 ? "s" : ""}`
          : "Aucune demande en cours",
    },
    {
      id: "filiales",
      title: "Jours validés",
      value: String(summary.used ?? 0),
      subtitle: `Sur ${summary.total ?? 0} jours`,
    },
  ];

  return (
    <div className="employee-page employee-page--admin rh-liste-conges rh-liste-conges--portal">
      <header className="employee-page__head employee-page__head--row">
        <div>
          <h1>Mes congés</h1>
          <p className="employee-page__intro">
            Suivez votre solde et vos demandes dans le même esprit que l’espace
            admin.
          </p>
        </div>
        <Link to="/mon-espace/conges/nouveau" className="btn-primary">
          Nouvelle demande
        </Link>
      </header>

      {!loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 mb-5">
          {kpis.map((stat, index) => (
            <DashboardKpi key={stat.id} stat={stat} index={index} />
          ))}
        </div>
      ) : null}

      {!loading ? (
        <LeaveBalancesList balances={summary.balances} year={summary.year} />
      ) : null}

      {loading ? (
        <p className="employee-page-loading">Chargement…</p>
      ) : items.length === 0 ? (
        <div className="employee-empty">
          <p>Aucune demande de congé pour le moment.</p>
          <Link to="/mon-espace/conges/nouveau" className="btn-primary">
            Déposer une demande
          </Link>
        </div>
      ) : (
        <>
          <div className="employee-desktop-only">
            <ZebraDataTable
              columns={columns}
              rows={items}
              getRowKey={(row) => row.id}
              onRowClick={openDetail}
            />
          </div>

          <ul className="employee-mobile-cards" aria-label="Demandes de congé">
            {items.map((row) => (
              <li key={row.id} className="employee-mobile-card">
                <button
                  type="button"
                  className="employee-mobile-card__hit"
                  onClick={() => openDetail(row)}
                >
                  <div className="employee-mobile-card__head">
                    <strong>{row.typeConge || "Congé"}</strong>
                    <span className="employee-mobile-card__status">{row.statut}</span>
                  </div>
                  <p className="employee-mobile-card__meta">
                    {row.dateDebutLabel || row.dateDebut || "—"} →{" "}
                    {row.dateFinLabel || row.dateFin || "—"}
                    {row.nbJours != null ? ` · ${row.nbJours} j` : ""}
                  </p>
                  {row.reference ? (
                    <p className="employee-mobile-card__ref">{row.reference}</p>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
