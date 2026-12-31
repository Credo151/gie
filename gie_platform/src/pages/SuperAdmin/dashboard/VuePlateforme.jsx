import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Building2,
  ChevronRight,
  FileClock,
  Globe2,
  Layers3,
  Network,
  Power,
} from "lucide-react";
import { COMPANY_TYPE_LABELS } from "../../../constants/companyTypes";
import Badge from "./Badge";
import DonutCounts from "./DonutCounts";
import EvolutionPlateformeChart from "./EvolutionPlateformeChart";
import Panel from "./Panel";
import StatTile from "./StatTile";
import { formatNumber, formatPercent } from "./formatters";
import { countryDisplayLabel } from "../../../utils/countryFlag";
import { buildPlatformDashboard } from "./platformDashboardAnalytics";

const KPI_CONFIG = {
  entreprises: { Icone: Building2, ton: "marque" },
  actives: { Icone: Power, ton: "vert" },
  filiales: { Icone: Network, ton: "bleu" },
  demandes: { Icone: FileClock, ton: "orange" },
};

const DOSSIERS_VISIBLES = 6;

function formatDate(value) {
  if (!value) {
    return "-";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** « Avec Quitus 1796804461330 » → « Avec Quitus…330 » */
function formatCompanyLabel(name) {
  const raw = String(name || "").trim();
  if (!raw) return "—";

  const quitusMatch = raw.match(/^(.*?Quitus)\s+(\d{4,})$/i);
  if (quitusMatch) {
    return `${quitusMatch[1]}…${quitusMatch[2].slice(-3)}`;
  }

  const trailingId = raw.match(/^(.*?)\s+(\d{4,})$/);
  if (trailingId) {
    return `${trailingId[1]}…${trailingId[2].slice(-3)}`;
  }

  return raw;
}

function formatHealthValue(item) {
  if (item.valeur == null || Number.isNaN(item.valeur)) {
    return "-";
  }

  if (item.format === "percent") {
    return formatPercent(item.valeur);
  }

  if (item.format === "days") {
    return `${item.valeur.toLocaleString("fr-FR", {
      maximumFractionDigits: 1,
    })} j`;
  }

  return item.valeur.toLocaleString("fr-FR", {
    maximumFractionDigits: 1,
  });
}

function getScoreSummary(score) {
  if (score >= 85) {
    return "Pilotage tres solide";
  }

  if (score >= 70) {
    return "Plateforme bien tenue";
  }

  if (score >= 55) {
    return "Suivi correct mais perfectible";
  }

  return "Attention requise sur plusieurs indicateurs";
}

export default function VuePlateforme({
  companies = [],
  applications = [],
  stats = null,
  demandes = [],
  demandesEnAttente = 0,
  lienDemandes,
  lienEntreprises,
  lienDemande,
  onNavigate,
}) {
  const [repartitionKey, setRepartitionKey] = useState("type");

  const dashboard = useMemo(() => {
    try {
      return buildPlatformDashboard({
        companies,
        applications,
        stats,
      });
    } catch (error) {
      console.error("buildPlatformDashboard", error);
      return {
        kpis: [],
        evolution: [],
        parType: [],
        parPays: [],
        parModule: [],
        sante: [],
        alertes: [
          {
            id: "error",
            niveau: "danger",
            titre: "Donnees tableau de bord indisponibles",
            detail: error?.message || "Erreur de calcul",
          },
        ],
        flux: {
          nouvelles30: 0,
          demandes30: 0,
          traitees30: 0,
          avecQuitus: 0,
          sieges: 0,
          meres: 0,
          autonomes: 0,
          suspendues: 0,
          scoreGestion: 0,
        },
        totaux: {
          entreprises: 0,
          actives: 0,
          filiales: 0,
          meres: 0,
          demandesEnAttente: 0,
        },
      };
    }
  }, [applications, companies, stats]);

  const repartitionOptions = useMemo(
    () => [
      {
        key: "type",
        label: "Type",
        title: "Repartition par type",
        items: dashboard.parType,
        totalLabel: "Entités",
        emptyLabel: "Aucun type disponible",
      },
      {
        key: "pays",
        label: "Pays",
        title: "Top pays",
        items: dashboard.parPays,
        totalLabel: "Pays couverts",
        emptyLabel: "Aucun pays renseigne",
      },
      {
        key: "modules",
        label: "Modules",
        title: "Modules actifs",
        items: dashboard.parModule,
        totalLabel: "Activations",
        emptyLabel: "Aucun module actif",
      },
    ],
    [dashboard.parModule, dashboard.parPays, dashboard.parType],
  );

  const repartition =
    repartitionOptions.find((option) => option.key === repartitionKey) ||
    repartitionOptions[0];
  const dossiersVisibles = demandes.slice(0, DOSSIERS_VISIBLES);
  const dossiersRestants = Math.max(demandesEnAttente - dossiersVisibles.length, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {dashboard.kpis.map((kpi, index) => {
          const config = KPI_CONFIG[kpi.id] || KPI_CONFIG.entreprises;

          return (
            <StatTile
              key={kpi.id}
              Icone={config.Icone}
              ton={config.ton}
              valeur={kpi.valeur}
              label={kpi.label}
              aide={kpi.aide}
              variation={kpi.variation}
              variationLabel={kpi.variationLabel}
              inverse={kpi.inverse}
              delay={index * 70}
              onOpen={
                lienEntreprises && kpi.id !== "demandes"
                  ? () => onNavigate(lienEntreprises)
                  : lienDemandes && kpi.id === "demandes"
                    ? () => onNavigate(lienDemandes)
                    : undefined
              }
            />
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,0.95fr)]">
        <Panel
          title="Evolution de la plateforme"
          action={
            lienEntreprises ? (
              <Link
                to={lienEntreprises}
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#557C91] no-underline"
              >
                Voir les entreprises
                <ChevronRight size={14} aria-hidden />
              </Link>
            ) : null
          }
        >
          <div className="mb-4 flex flex-wrap gap-2">
            <Badge ton="info">{formatNumber(dashboard.totaux.entreprises)} entreprises</Badge>
            <Badge ton="ok">{formatNumber(dashboard.totaux.actives)} actives</Badge>
            <Badge ton="info">{formatNumber(dashboard.totaux.meres)} mères</Badge>
            <Badge ton="groupe">{formatNumber(dashboard.totaux.filiales)} filiales</Badge>
            <Badge ton="attention">
              {formatNumber(dashboard.totaux.demandesEnAttente)} en attente
            </Badge>
          </div>
          <EvolutionPlateformeChart mois={dashboard.evolution} />
        </Panel>

        <Panel title="Score de gestion">
          <div className="flex flex-col gap-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="m-0 text-sm font-semibold uppercase tracking-[0.08em] text-slate-500">
                    Score global
                  </p>
                  <p className="m-0 mt-1 text-4xl font-extrabold tabular-nums text-[#263746]">
                    {dashboard.flux.scoreGestion}
                    <span className="ml-1 text-lg font-bold text-slate-500">/100</span>
                  </p>
                </div>
                <Badge
                  ton={
                    dashboard.flux.scoreGestion >= 80
                      ? "ok"
                      : dashboard.flux.scoreGestion >= 60
                        ? "attention"
                        : "danger"
                  }
                >
                  {getScoreSummary(dashboard.flux.scoreGestion)}
                </Badge>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-[#557C91]"
                  style={{ width: `${dashboard.flux.scoreGestion}%` }}
                />
              </div>
            </div>

            <div className="space-y-3">
              {dashboard.sante.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="m-0 text-sm font-semibold text-slate-900">
                        {item.label}
                      </p>
                      <p className="m-0 mt-1 text-xs font-medium text-slate-500">
                        {item.detail}
                      </p>
                    </div>
                    <Badge ton={item.ton}>{formatHealthValue(item)}</Badge>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="m-0 mb-3 text-sm font-semibold text-slate-900">Alertes</p>
              <div className="space-y-2">
                {dashboard.alertes.map((alerte) => (
                  <div
                    key={alerte.id}
                    className="rounded-lg border border-slate-200 bg-white p-3"
                  >
                    <div className="flex items-start gap-2">
                      <Badge ton={alerte.niveau}>{alerte.niveau}</Badge>
                      <div className="min-w-0">
                        <p className="m-0 text-sm font-semibold text-slate-900">
                          {alerte.titre}
                        </p>
                        <p className="m-0 mt-1 text-xs font-medium text-slate-500">
                          {alerte.detail}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel title={repartition.title}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="admin-seg">
              {repartitionOptions.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  className={`admin-seg__btn${
                    option.key === repartition.key ? " is-active" : ""
                  }`}
                  onClick={() => setRepartitionKey(option.key)}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-sm text-slate-500">
              {repartition.key === "type" ? <Building2 size={16} aria-hidden /> : null}
              {repartition.key === "pays" ? <Globe2 size={16} aria-hidden /> : null}
              {repartition.key === "modules" ? <Layers3 size={16} aria-hidden /> : null}
            </div>
          </div>

          <DonutCounts
            items={repartition.items}
            totalLabel={repartition.totalLabel}
            emptyLabel={repartition.emptyLabel}
          />
        </Panel>

        <Panel title="Flux 30 j.">
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-1">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="m-0 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                  Nouvelles entreprises
                </p>
                <p className="m-0 mt-1 text-2xl font-extrabold tabular-nums text-[#263746]">
                  {formatNumber(dashboard.flux.nouvelles30)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="m-0 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                  Demandes recues
                </p>
                <p className="m-0 mt-1 text-2xl font-extrabold tabular-nums text-[#263746]">
                  {formatNumber(dashboard.flux.demandes30)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="m-0 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                  Demandes traitees
                </p>
                <p className="m-0 mt-1 text-2xl font-extrabold tabular-nums text-[#263746]">
                  {formatNumber(dashboard.flux.traitees30)}
                </p>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
              <div className="flex items-center justify-between gap-3 text-sm text-slate-700">
                <span>Avec Quitus</span>
                <strong>{formatNumber(dashboard.flux.avecQuitus)}</strong>
              </div>
              <div className="flex items-center justify-between gap-3 text-sm text-slate-700">
                <span>Sieges</span>
                <strong>{formatNumber(dashboard.flux.sieges)}</strong>
              </div>
              <div className="flex items-center justify-between gap-3 text-sm text-slate-700">
                <span>Mères</span>
                <strong>{formatNumber(dashboard.flux.meres)}</strong>
              </div>
              <div className="flex items-center justify-between gap-3 text-sm text-slate-700">
                <span>Autonomes</span>
                <strong>{formatNumber(dashboard.flux.autonomes)}</strong>
              </div>
              <div className="flex items-center justify-between gap-3 text-sm text-slate-700">
                <span>Suspendues</span>
                <strong>{formatNumber(dashboard.flux.suspendues)}</strong>
              </div>
            </div>
          </div>
        </Panel>

        <Panel
          title="Dossiers a examiner"
          action={
            <Link
              to={lienDemandes}
              className="inline-flex items-center gap-1 text-sm font-semibold text-[#557C91] no-underline"
            >
              Toutes les demandes
              <ChevronRight size={14} aria-hidden />
            </Link>
          }
          bodyClassName="px-0 pb-2"
        >
          <div className="mb-2 flex items-center gap-2 px-4">
            <FileClock size={16} aria-hidden className="text-slate-600" />
            <p className="m-0 text-sm font-medium text-slate-700">
              {demandesEnAttente
                ? `${formatNumber(demandesEnAttente)} demande${demandesEnAttente > 1 ? "s" : ""} en attente`
                : "Aucun dossier en attente"}
            </p>
          </div>

          {demandes.length === 0 ? (
            <div className="mx-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center">
              <p className="m-0 text-sm font-semibold text-slate-900">
                Aucun dossier a traiter
              </p>
              <p className="m-0 mt-1 text-sm text-slate-500">
                La file d'examen est vide pour le moment.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[360px] border-collapse text-left text-sm text-slate-700">
                <thead>
                  <tr className="text-xs uppercase tracking-[0.08em] text-slate-500">
                    <th className="px-4 py-2 font-semibold">Entreprise</th>
                    <th className="px-3 py-2 font-semibold">Lieu</th>
                    <th className="px-4 py-2 font-semibold">Reçu le</th>
                  </tr>
                </thead>
                <tbody>
                  {dossiersVisibles.map((demande) => (
                    <tr
                      key={demande.id}
                      tabIndex={0}
                      onClick={() => onNavigate(lienDemande(demande.id))}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          onNavigate(lienDemande(demande.id));
                        }
                      }}
                      className="cursor-pointer border-t border-slate-100 transition-colors hover:bg-slate-50"
                    >
                      <td className="px-4 py-3">
                        <strong className="block text-[15px] font-semibold text-slate-900">
                          {formatCompanyLabel(demande.companyName)}
                        </strong>
                        <span className="mt-0.5 block text-xs font-medium text-slate-500">
                          {COMPANY_TYPE_LABELS[demande.companyType] || "Autonome"}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-slate-600">
                        {[demande.city, countryDisplayLabel(demande.country) || demande.country].filter(Boolean).join(", ") ||
                          "—"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                        {formatDate(demande.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {dossiersRestants > 0 ? (
                <p className="m-0 border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
                  et {formatNumber(dossiersRestants)} autre{dossiersRestants > 1 ? "s" : ""} dossier{dossiersRestants > 1 ? "s" : ""} dans{" "}
                  <Link to={lienDemandes} className="font-semibold text-[#557C91] no-underline">
                    Toutes les demandes
                  </Link>
                </p>
              ) : null}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
