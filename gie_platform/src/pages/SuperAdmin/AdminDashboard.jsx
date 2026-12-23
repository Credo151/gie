import React, { Component, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { ADMIN_BASE } from "../../constants/routes";
import { getApplications } from "../../services/applicationsService";
import { getCompanies, getPlatformStats } from "../../services/companiesService";
import authService from "../../services/authService";
import { isStrictSuperAdmin } from "../../utils/authRedirect";
import VuePlateforme from "./dashboard/VuePlateforme";
import QuotaAlertsPanel from "../../components/features/super-admin/QuotaAlertsPanel";
import EmployeeCountRequestsPanel from "../../components/features/super-admin/EmployeeCountRequestsPanel";

class DashboardErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-6 text-sm text-rose-800">
          <p className="m-0 font-bold">Impossible d&apos;afficher le tableau de bord.</p>
          <p className="m-0 mt-2 font-medium">
            {this.state.error?.message || "Erreur de rendu inattendue."}
          </p>
          <button
            type="button"
            className="mt-4 inline-flex h-8 items-center rounded-md bg-[#557C91] px-3 text-xs font-semibold text-white"
            onClick={() => this.setState({ error: null })}
          >
            Réessayer
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="h-[120px] animate-pulse rounded-xl border border-slate-200 bg-slate-100"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,0.95fr)]">
        <div className="h-[420px] animate-pulse rounded-2xl border border-slate-200 bg-slate-100" />
        <div className="h-[420px] animate-pulse rounded-2xl border border-slate-200 bg-slate-100" />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="h-[420px] animate-pulse rounded-2xl border border-slate-200 bg-slate-100" />
        <div className="h-[420px] animate-pulse rounded-2xl border border-slate-200 bg-slate-100" />
        <div className="h-[420px] animate-pulse rounded-2xl border border-slate-200 bg-slate-100" />
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const canManage = isStrictSuperAdmin(authService.getUser());

  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [applications, setApplications] = useState([]);

  useEffect(() => {
    let cancelled = false;

    async function loadDashboard() {
      setLoading(true);

      try {
        const [platformStatsResult, companyListResult, applicationListResult] =
          await Promise.allSettled([
            getPlatformStats(),
            getCompanies({ topLevel: true }),
            getApplications(),
          ]);

        if (cancelled) {
          return;
        }

        setStats(
          platformStatsResult.status === "fulfilled"
            ? platformStatsResult.value || null
            : null,
        );
        setCompanies(
          companyListResult.status === "fulfilled" &&
            Array.isArray(companyListResult.value)
            ? companyListResult.value
            : [],
        );
        setApplications(
          applicationListResult.status === "fulfilled" &&
            Array.isArray(applicationListResult.value)
            ? applicationListResult.value
            : [],
        );
      } catch {
        if (cancelled) {
          return;
        }

        setStats(null);
        setCompanies([]);
        setApplications([]);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadDashboard();

    return () => {
      cancelled = true;
    };
  }, []);

  const pendingApplications = useMemo(
    () => applications.filter((application) => application?.status === "pending"),
    [applications],
  );

  const demandesEnAttente = Number.isFinite(stats?.pendingApplications)
    ? stats.pendingApplications
    : pendingApplications.length;

  return (
    <div className="admin-page admin-dashboard flex flex-col gap-4 text-[13px]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="m-0 text-lg font-extrabold tracking-tight text-black">
            Tableau de bord
          </h2>
          <p className="m-0 mt-0.5 text-sm font-medium text-black">
            Plateforme GIE : entreprises, modules et demandes d'inscription
          </p>
        </div>

        {canManage ? (
          <Link
            to={`${ADMIN_BASE}/entreprises/nouvelle`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--Couleurs-bouton-defaut,#557C91)] px-3 text-xs font-semibold !text-white no-underline transition-colors hover:bg-[var(--Couleurs-bouton-hover,#446578)] hover:!text-white"
          >
            <Plus size={14} aria-hidden />
            Nouvelle entreprise
          </Link>
        ) : null}
      </header>

      <QuotaAlertsPanel />
      <EmployeeCountRequestsPanel />

      {loading ? (
        <DashboardSkeleton />
      ) : (
        <DashboardErrorBoundary>
          <VuePlateforme
            companies={companies}
            applications={applications}
            stats={stats}
            demandes={pendingApplications}
            demandesEnAttente={demandesEnAttente}
            lienDemandes={`${ADMIN_BASE}/demandes`}
            lienEntreprises={`${ADMIN_BASE}/entreprises`}
            lienDemande={(id) => `${ADMIN_BASE}/demandes/${id}`}
            onNavigate={navigate}
          />
        </DashboardErrorBoundary>
      )}
    </div>
  );
}
