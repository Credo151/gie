import React from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import KpiCard from "./dashboard/KpiCard";
import Panel from "./dashboard/Panel";
import VentesChart from "./dashboard/VentesChart";
import FinanceAlerteList from "./finances/FinanceAlerteList";
import FinanceDemoBadge from "./finances/FinanceDemoBadge";
import useGieFinanceData from "./finances/useGieFinanceData";

/**
 * Vue d'ensemble finances plateforme GIE —
 * contrats, factures et revenus liés aux entreprises inscrites.
 */
export default function FinancesAdmin() {
  const navigate = useNavigate();
  const { data, loading, error } = useGieFinanceData();

  if (loading) {
    return (
      <p className="m-0 py-8 text-center text-[14px] font-medium text-slate-500">
        Chargement…
      </p>
    );
  }

  if (error && !data) {
    return (
      <p
        role="alert"
        className="m-0 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-700"
      >
        {error}
      </p>
    );
  }

  const parc = data?.parc || {};

  return (
    <div className="admin-page flex flex-col gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div>
          <h2 className="m-0 text-[22px] font-extrabold tracking-tight text-[#263746]">
            Vue d&apos;ensemble
          </h2>
          <p className="m-0 mt-1 text-[13px] font-medium text-slate-600">
            Santé financière GIE - contrats et facturation des entreprises
            inscrites
            {parc.entreprises != null ? (
              <>
                {" "}
                · {parc.entreprises} entreprise{parc.entreprises > 1 ? "s" : ""}{" "}
                · {parc.actives} active{parc.actives > 1 ? "s" : ""}
              </>
            ) : null}
          </p>
        </div>
        {data?.demo ? <FinanceDemoBadge /> : null}
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(data?.kpis || []).map((kpi, index) => (
          <KpiCard key={kpi.id} kpi={kpi} index={index} />
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          title="Évolution des revenus"
          className="xl:col-span-2"
          delay={120}
        >
          <VentesChart mois={data?.evolution || []} devise={data?.devise || "XOF"} />
        </Panel>

        <Panel
          title="À traiter"
          delay={180}
          action={
            data?.alertes?.length ? (
              <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-600 ring-1 ring-rose-200">
                {data.alertes.length}
              </span>
            ) : null
          }
        >
          <FinanceAlerteList alertes={data?.alertes || []} />
        </Panel>
      </div>

      <Panel title="Explorer" delay={240}>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(data?.raccourcis || []).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => navigate(r.to)}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-3 text-left transition hover:border-slate-300"
            >
              <span className="min-w-0">
                <span className="block text-[13px] font-bold text-slate-800">
                  {r.label}
                </span>
                <span className="mt-0.5 block text-[11px] text-slate-500">
                  {r.detail}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-slate-400" aria-hidden />
            </button>
          ))}
        </div>
      </Panel>
    </div>
  );
}
