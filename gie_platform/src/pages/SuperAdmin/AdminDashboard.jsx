import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Building2,
  ChevronRight,
  Clock,
  Info,
  Plus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ADMIN_BASE } from "../../constants/routes";
import authService from "../../services/authService";
import { isStrictSuperAdmin } from "../../utils/authRedirect";
import { getPlatformStats } from "../../services/companiesService";
import { getApplications } from "../../services/applicationsService";
import { getSocieteIdsLiees } from "../../services/quitusLinkService";
import useAdminScopeCatalogue from "../../hooks/useAdminScopeCatalogue";
import useAdminScopeSocietes from "../../hooks/useAdminScopeSocietes";
import KpiCard from "./dashboard/KpiCard";
import Badge from "./dashboard/Badge";
import Panel from "./dashboard/Panel";
import VentesChart from "./dashboard/VentesChart";
import RepartitionChart from "./dashboard/RepartitionChart";
import ActiviteRecente from "./dashboard/ActiviteRecente";
import VuePlateforme from "./dashboard/VuePlateforme";
import { genererTableauDeBord } from "./dashboard/adminDashboardDemo";
import { formatNumber } from "./dashboard/formatters";

const NIVEAUX = {
  danger: {
    Icone: AlertTriangle,
    pastille: "bg-linear-to-br from-rose-400 to-rose-600 shadow-rose-500/30",
    carte: "hover:border-rose-200 hover:bg-rose-50/40",
  },
  warning: {
    Icone: Clock,
    pastille: "bg-linear-to-br from-amber-400 to-orange-500 shadow-amber-500/30",
    carte: "hover:border-amber-200 hover:bg-amber-50/40",
  },
  info: {
    Icone: Info,
    pastille: "bg-linear-to-br from-sky-400 to-indigo-500 shadow-sky-500/30",
    carte: "hover:border-sky-200 hover:bg-sky-50/40",
  },
};

function Vide({ children }) {
  return (
    <p className="m-0 py-6 text-center text-[12px] text-slate-500">{children}</p>
  );
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const canManage = isStrictSuperAdmin(authService.getUser());
  const { scope, filiales } = useAdminScopeCatalogue();
  const { societes } = useAdminScopeSocietes(scope);
  const [stats, setStats] = useState(null);
  const [demandes, setDemandes] = useState([]);

  useEffect(() => {
    let annule = false;
    Promise.all([getPlatformStats(), getApplications({ status: "pending" })])
      .then(([s, apps]) => {
        if (annule) return;
        setStats(s);
        setDemandes(Array.isArray(apps) ? apps : []);
      })
      .catch(() => {
        if (annule) return;
        setStats(null);
        setDemandes([]);
      });
    return () => {
      annule = true;
    };
  }, []);

  const filiale = filiales.find((f) => f.code === scope.filialeCode);
  const devise = filiale?.devise || "EUR";
  const demandesEnAttente = stats?.pendingApplications ?? demandes.length;

  const data = useMemo(() => {
    if (!scope.groupId || !scope.filialeCode) return null;
    return genererTableauDeBord({
      scope,
      devise,
      societes,
      societesLiees: getSocieteIdsLiees(),
      demandesEnAttente,
    });
  }, [scope, devise, societes, demandesEnAttente]);

  const statsPlateforme = [
    { id: "entreprises", label: "Entreprises", aide: "inscrites sur GIE", valeur: stats?.companies, to: `${ADMIN_BASE}/entreprises` },
    { id: "actives", label: "Actives", aide: "en service", valeur: stats?.activeCompanies, to: `${ADMIN_BASE}/entreprises` },
    { id: "filiales", label: "Filiales", aide: "rattachées à un groupe", valeur: stats?.subsidiaries, to: `${ADMIN_BASE}/entreprises` },
    { id: "demandes", label: "Demandes", aide: "en attente de réponse", valeur: demandesEnAttente, to: `${ADMIN_BASE}/demandes` },
  ];

  return (
    <div className="admin-page admin-dashboard flex flex-col gap-4 text-[13px]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="m-0 text-lg font-extrabold tracking-tight text-[var(--Couleurs-Primaire-950,#263746)]">
            Tableau de bord
          </h2>
          <p className="m-0 mt-0.5 truncate text-[12px] text-slate-500">
            {scope.groupName || "—"}
            <span aria-hidden> › </span>
            {scope.filialeName || "—"} · {devise}
            <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Données de démonstration
            </span>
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

      {data ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {data.kpis.map((kpi, i) => (
              <KpiCard key={kpi.id} kpi={kpi} index={i} />
            ))}
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Panel
              title={`Ventes, dépenses et bénéfice par mois (en ${devise})`}
              className="xl:col-span-2"
              delay={320}
            >
              <VentesChart mois={data.mois} devise={devise} />
            </Panel>

            <Panel title="Répartition des dépenses" delay={400}>
              <RepartitionChart
                repartition={data.repartition}
                total={data.chargesTotales}
                devise={devise}
              />
            </Panel>
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Panel
              title="Sociétés de la filiale"
              className="xl:col-span-2"
              delay={480}
              action={
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                  {data.lignesSocietes.length} société
                  {data.lignesSocietes.length > 1 ? "s" : ""}
                </span>
              }
              bodyClassName="px-0 pb-2"
            >
              {data.lignesSocietes.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                  <span className="grid size-11 place-items-center rounded-2xl bg-slate-100 text-slate-400">
                    <Building2 size={20} aria-hidden />
                  </span>
                  <p className="m-0 text-[12px] font-semibold text-slate-600">
                    Aucune société Quitus pour cette filiale
                  </p>
                  <p className="m-0 text-[11px] text-slate-400">
                    Elles apparaîtront ici dès qu'une société sera créée dans Quitus.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[12px]">
                    <thead>
                      <tr className="bg-slate-50/80 text-[11px] uppercase tracking-wide text-slate-500">
                        <th className="px-4 py-2 font-semibold">Société</th>
                        <th className="px-2 py-2 font-semibold">Devise</th>
                        <th className="px-2 py-2 font-semibold">Exercice</th>
                        <th className="px-2 py-2 text-right font-semibold">Écritures</th>
                        <th className="px-2 py-2 font-semibold">Lien GIE</th>
                        <th className="px-4 py-2 font-semibold">Comptabilité</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.lignesSocietes.map((l, i) => (
                        <tr
                          key={l.id}
                          className="admin-rise border-t border-slate-100 transition-colors hover:bg-slate-50/80"
                          style={{ "--rise-delay": `${560 + i * 60}ms` }}
                        >
                          <td className="px-4 py-2.5 font-semibold text-slate-800">
                            <span className="flex items-center gap-2.5">
                              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-linear-to-br from-[#6b97ad] to-[#3f6377] text-white shadow-md shadow-[#557C91]/30">
                                <Building2 size={15} aria-hidden />
                              </span>
                              {l.nom}
                            </span>
                          </td>
                          <td className="px-2 py-2.5">
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">
                              {l.devise}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-slate-600">
                            {l.exercice}
                          </td>
                          <td className="px-2 py-2.5 text-right font-semibold tabular-nums text-slate-700">
                            {formatNumber(l.ecritures)}
                          </td>
                          <td className="px-2 py-2.5">
                            <Badge ton={l.liee ? "ok" : "neutre"}>
                              {l.liee ? "Liée" : "Non liée"}
                            </Badge>
                          </td>
                          <td className="px-4 py-2.5">
                            <Badge ton={l.aCloturer ? "attention" : "ok"}>
                              {l.aCloturer ? "À clôturer" : "À jour"}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            <Panel
              title="À traiter"
              delay={560}
              action={
                <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-600 ring-1 ring-rose-200">
                  {data.alertes.length}
                </span>
              }
            >
              <ul className="m-0 list-none space-y-2 p-0">
                {data.alertes.map((a) => {
                  const { Icone, pastille, carte } = NIVEAUX[a.niveau] || NIVEAUX.info;
                  const contenu = (
                    <>
                      <span
                        className={cn(
                          "grid size-9 shrink-0 place-items-center rounded-xl text-white shadow-md transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6",
                          pastille,
                        )}
                      >
                        <Icone size={16} aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <strong className="block truncate text-[12px] text-slate-800">
                          {a.titre}
                        </strong>
                        <span className="block truncate text-[11px] text-slate-500">
                          {a.detail}
                        </span>
                      </span>
                      {a.to ? (
                        <ChevronRight
                          size={16}
                          aria-hidden
                          className="shrink-0 text-slate-300 transition-all duration-300 group-hover:translate-x-0.5 group-hover:text-slate-500"
                        />
                      ) : null}
                    </>
                  );
                  const base =
                    "group flex w-full items-center gap-3 rounded-xl border border-slate-100 bg-white p-2.5 text-left transition-all duration-300";
                  return (
                    <li key={a.id}>
                      {a.to ? (
                        <button
                          type="button"
                          onClick={() => navigate(a.to)}
                          className={cn(
                            base,
                            "cursor-pointer hover:-translate-y-0.5 hover:shadow-md",
                            carte,
                          )}
                        >
                          {contenu}
                        </button>
                      ) : (
                        <div className={base}>{contenu}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Panel>
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <ActiviteRecente activite={data.activite} delay={640} />

            <VuePlateforme
              className="xl:col-span-2"
              delay={720}
              tuiles={statsPlateforme}
              demandes={demandes}
              demandesEnAttente={demandesEnAttente}
              lienTout={`${ADMIN_BASE}/entreprises`}
              lienDemande={(id) => `${ADMIN_BASE}/demandes/${id}`}
              onNavigate={navigate}
            />
          </div>
        </>
      ) : (
        <Vide>Chargement du périmètre…</Vide>
      )}
    </div>
  );
}







