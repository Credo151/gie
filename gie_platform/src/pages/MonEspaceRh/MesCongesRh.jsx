import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import authService from "../../services/authService";
import { getCongesForEmploye } from "../../services/congesService";
import { computeCongesSummary } from "../../services/rhSharedService";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import { buildEmployeeCongesTableColumns } from "./employeeCongesTableColumns";

export default function MesCongesRh() {
  const navigate = useNavigate();
  const user = authService.getUser();
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    remaining: 30,
    pending: 0,
    used: 0,
    total: 30,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.employeeId) {
      setLoading(false);
      return;
    }

    getCongesForEmploye(user.employeeId)
      .then((list) => {
        setItems(list);
        setSummary(computeCongesSummary(list, user.employeeId));
      })
      .finally(() => setLoading(false));
  }, [user?.employeeId]);

  const columns = useMemo(() => buildEmployeeCongesTableColumns(), []);

  const openDetail = useCallback(
    (row) => navigate(`/mon-espace/conges/${row.id}`),
    [navigate],
  );

  return (
    <div className="employee-page rh-liste-conges rh-liste-conges--portal">
      <header className="employee-page__head employee-page__head--row">
        <div>
          <h1>Mes congés</h1>
        </div>
        <Link to="/mon-espace/conges/nouveau" className="btn-primary">
          Nouvelle demande
        </Link>
      </header>

      {!loading ? (
        <div className="employee-conges-summary" aria-label="Synthèse congés">
          <div className="employee-conges-summary__card employee-conges-summary__card--featured">
            <span className="employee-conges-summary__label">Solde restant</span>
            <span className="employee-conges-summary__value">
              {summary.remaining} jour{summary.remaining > 1 ? "s" : ""}
            </span>
          </div>
          <div className="employee-conges-summary__card">
            <span className="employee-conges-summary__label">En attente</span>
            <span className="employee-conges-summary__value">
              {summary.reserved} jour{summary.reserved > 1 ? "s" : ""}
            </span>
            {summary.pending > 0 ? (
              <span className="employee-conges-summary__meta">
                {summary.pending} demande{summary.pending > 1 ? "s" : ""}
              </span>
            ) : null}
          </div>
          <div className="employee-conges-summary__card">
            <span className="employee-conges-summary__label">Jours validés</span>
            <span className="employee-conges-summary__value">
              {summary.used} / {summary.total}
            </span>
          </div>
        </div>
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
        <ZebraDataTable
          columns={columns}
          rows={items}
          getRowKey={(row) => row.id}
          onRowClick={openDetail}
        />
      )}
    </div>
  );
}
