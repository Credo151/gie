import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ADMIN_BASE } from "../../constants/routes";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import StatCard from "../../components/features/dashboard/StatCard";
import PlusIcon from "../../components/icons/PlusIcon";
import {
  SvgAlertes,
  SvgBenefice,
  SvgEmployees,
  SvgVentes,
} from "../../components/features/dashboard/Icons";
import { getCompanies, getPlatformStats } from "../../services/companiesService";
import { getApplications } from "../../services/applicationsService";
import { COMPANY_TYPE_LABELS } from "../../constants/companyTypes";
import authService from "../../services/authService";
import { isStrictSuperAdmin } from "../../utils/authRedirect";

function initial(name) {
  return String(name || "?").trim().charAt(0).toUpperCase() || "?";
}

function formatShortDate(value) {
  if (!value) return "";
  const date = new Date(String(value).replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const canManage = isStrictSuperAdmin(authService.getUser());
  const [stats, setStats] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [pendingApps, setPendingApps] = useState([]);

  const reload = useCallback(() => {
    Promise.all([getPlatformStats(), getCompanies({ topLevel: true }), getApplications({ status: "pending" })])
      .then(([s, list, apps]) => {
        setStats(s);
        setCompanies(Array.isArray(list) ? list.slice(0, 5) : []);
        setPendingApps(Array.isArray(apps) ? apps.slice(0, 5) : []);
      })
      .catch(() => {
        setStats(null);
        setCompanies([]);
        setPendingApps([]);
      });
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const pendingCount = stats?.pendingApplications ?? pendingApps.length;

  const statCards = [
    {
      title: "Entreprises",
      value: stats?.companies ?? "—",
      subtitle: "Clients enregistrés",
      Icon: SvgVentes,
      onClick: () => navigate(`${ADMIN_BASE}/entreprises`),
    },
    {
      title: "Actives",
      value: stats?.activeCompanies ?? "—",
      subtitle: "Contrats actifs",
      Icon: SvgBenefice,
      onClick: () => navigate(`${ADMIN_BASE}/entreprises`),
    },
    {
      title: "Filiales",
      value: stats?.subsidiaries ?? "—",
      subtitle: "Rattachées à un siège",
      Icon: SvgEmployees,
    },
    {
      title: "Demandes en attente",
      value: stats?.pendingApplications ?? pendingApps.length ?? "—",
      subtitle: "Dossiers à examiner",
      Icon: SvgAlertes,
      onClick: () => navigate(`${ADMIN_BASE}/demandes`),
    },
  ];

  return (
    <div className="admin-page admin-dashboard">
      <ListPageHeader
        className="admin-page-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[{ label: "Administration GIE", current: true }]}
          />
        }
        title="Tableau de bord"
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

      <div className="admin-stats-grid">
        {statCards.map((card) => (
          <StatCard key={card.title} {...card} />
        ))}
      </div>

      <div className="admin-dashboard-split">
        <section className="admin-panel admin-dash-card">
          <div className="admin-dash-card__head">
            <h2>
              Dossiers à examiner
              {pendingCount ? <span className="admin-dash-card__count">{pendingCount}</span> : null}
            </h2>
            <Link to={`${ADMIN_BASE}/demandes`} className="admin-dash-card__link">
              Voir tout
            </Link>
          </div>
          {pendingApps.length === 0 ? (
            <p className="admin-empty-inline">Aucun dossier en attente.</p>
          ) : (
            <ul className="admin-dash-list">
              {pendingApps.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    className="admin-dash-list__row"
                    onClick={() => navigate(`${ADMIN_BASE}/demandes/${row.id}`)}
                  >
                    <span className="admin-dash-list__avatar" aria-hidden>
                      {initial(row.companyName)}
                    </span>
                    <span className="admin-dash-list__main">
                      <strong>{row.companyName}</strong>
                      <span>
                        {[row.contactName, row.contactEmail].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="admin-dash-list__meta">
                      {row.country ? <span className="admin-dash-list__tag">{row.country}</span> : null}
                      <span className="admin-dash-list__date">{formatShortDate(row.createdAt)}</span>
                    </span>
                    <span className="admin-dash-list__chevron" aria-hidden>›</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="admin-panel admin-dash-card">
          <div className="admin-dash-card__head">
            <h2>Dernières entreprises</h2>
            <Link to={`${ADMIN_BASE}/entreprises`} className="admin-dash-card__link">
              Voir tout
            </Link>
          </div>
          {companies.length === 0 ? (
            <div className="admin-empty-state">
              <p>Aucune entreprise enregistrée pour le moment.</p>
              {canManage ? (
                <Link
                  to={`${ADMIN_BASE}/entreprises/nouvelle`}
                  className="btn-primary"
                >
                  Créer la première entreprise
                </Link>
              ) : null}
            </div>
          ) : (
            <ul className="admin-dash-list">
              {companies.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    className="admin-dash-list__row"
                    onClick={() => navigate(`${ADMIN_BASE}/entreprises/${row.id}`)}
                  >
                    <span className="admin-dash-list__avatar" aria-hidden>
                      {initial(row.name)}
                    </span>
                    <span className="admin-dash-list__main">
                      <strong>{row.name}</strong>
                      <span>
                        {COMPANY_TYPE_LABELS[row.companyType] || "Autonome"}
                        {row.status === "suspended" ? " · Suspendue" : ""}
                      </span>
                    </span>
                    <span className="admin-dash-list__chevron" aria-hidden>›</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
