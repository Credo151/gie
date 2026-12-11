import React, { useMemo } from "react";
import KpiCard from "../dashboard/KpiCard";
import Panel from "../dashboard/Panel";
import RepartitionChart from "../dashboard/RepartitionChart";
import VentesChart from "../dashboard/VentesChart";
import { formatMoneyParts } from "../dashboard/formatters";
import FinanceDemoBadge from "./FinanceDemoBadge";
import useGieFinanceData from "./useGieFinanceData";

export default function FinancesRevenus() {
  const { data, loading } = useGieFinanceData();

  const kpis = useMemo(() => {
    if (!data) return [];
    const t = data.totaux;
    const gieSeul = data.repartitionOffres.find((r) => r.nom === "GIE seul")?.valeur || 0;
    const gieQuitus =
      data.repartitionOffres.find((r) => r.nom === "GIE + Quitus")?.valeur || 0;
    return [
      {
        id: "ca",
        titre: "Revenus 12 mois",
        ...formatMoneyParts(t.revenus12m, data.devise),
        montant: t.revenus12m,
        devise: data.devise,
        detail: "Total facturé aux entreprises du parc GIE",
        variation: 0.176,
      },
      {
        id: "resultat",
        titre: "Part GIE + Quitus",
        ...formatMoneyParts(gieQuitus, data.devise),
        montant: gieQuitus,
        devise: data.devise,
        detail: `${data.parc.avecQuitus} entreprise${data.parc.avecQuitus > 1 ? "s" : ""} avec offre combinée`,
        variation: 0.09,
      },
      {
        id: "tresorerie",
        titre: "Part GIE seul",
        ...formatMoneyParts(gieSeul, data.devise),
        montant: gieSeul,
        devise: data.devise,
        detail: `${data.parc.gieSeul} entreprise${data.parc.gieSeul > 1 ? "s" : ""} sans modules facturation Quitus`,
        variation: 0.04,
      },
    ];
  }, [data]);

  if (loading || !data) {
    return (
      <p className="m-0 py-8 text-center text-[14px] font-medium text-slate-500">
        Chargement…
      </p>
    );
  }

  const totalRepart =
    data.repartitionOffres.reduce((s, r) => s + r.valeur, 0) || 1;

  return (
    <div className="admin-page flex flex-col gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div>
          <h2 className="m-0 text-[22px] font-extrabold tracking-tight text-[#263746]">
            Revenus &amp; évolution
          </h2>
          <p className="m-0 mt-1 text-[13px] font-medium text-slate-600">
            Tendance des abonnements plateforme et répartition par offre
          </p>
        </div>
        {data.demo ? <FinanceDemoBadge /> : null}
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {kpis.map((kpi, index) => (
          <KpiCard key={kpi.id} kpi={kpi} index={index} />
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          title="Revenus, coûts plateforme et marge"
          className="xl:col-span-2"
          delay={120}
        >
          <VentesChart mois={data.evolution} devise={data.devise} />
        </Panel>

        <Panel title="Répartition par offre" delay={180}>
          <RepartitionChart
            repartition={data.repartitionOffres}
            total={totalRepart}
            devise={data.devise}
            totalLabel="Revenus 12 mois"
          />
        </Panel>
      </div>
    </div>
  );
}
