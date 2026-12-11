import React, { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import KpiCard from "../dashboard/KpiCard";
import Panel from "../dashboard/Panel";
import { formatMoney } from "../dashboard/formatters";
import FinanceDemoBadge from "./FinanceDemoBadge";
import useGieFinanceData from "./useGieFinanceData";

const STATUTS = [
  { id: "tous", label: "Tous" },
  { id: "actif", label: "Actifs" },
  { id: "en_retard", label: "En retard" },
  { id: "resilie", label: "Résiliés" },
];

const OFFRES = [
  { id: "toutes", label: "Toutes les offres" },
  { id: "gie", label: "GIE seul" },
  { id: "gie_quitus", label: "GIE + Quitus" },
];

const BADGE = {
  actif: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  en_retard: "bg-amber-50 text-amber-900 ring-amber-200",
  resilie: "bg-slate-100 text-slate-600 ring-slate-200",
};

const LABEL_STATUT = {
  actif: "Actif",
  en_retard: "En retard",
  resilie: "Résilié",
};

export default function FinancesContrats() {
  const { data, loading } = useGieFinanceData();
  const [statut, setStatut] = useState("tous");
  const [offre, setOffre] = useState("toutes");

  const contrats = data?.contrats || [];
  const filtres = useMemo(
    () =>
      contrats.filter((c) => {
        if (statut !== "tous" && c.statut !== statut) return false;
        if (offre !== "toutes" && c.offre !== offre) return false;
        return true;
      }),
    [contrats, statut, offre],
  );

  const kpis = useMemo(() => {
    if (!data) return [];
    const t = data.totaux;
    return [
      {
        id: "resultat",
        titre: "Contrats actifs",
        nombre: String(t.contratsActifs),
        unite: "",
        montant: t.contratsActifs,
        devise: "",
        detail: "Abonnements en cours sur la plateforme",
        variation: 0.05,
      },
      {
        id: "creances",
        titre: "En retard de paiement",
        nombre: String(t.contratsRetard),
        unite: "",
        montant: t.contratsRetard,
        devise: "",
        detail: "Contrats avec échéance dépassée",
        variation: -0.02,
        inverse: true,
      },
      {
        id: "ca",
        titre: "MRR",
        ...(() => {
          const parts = data.kpis.find((k) => k.id === "resultat");
          return {
            nombre: parts?.nombre || "—",
            unite: parts?.unite || "FCFA",
          };
        })(),
        montant: t.mrrActif,
        devise: data.devise,
        detail: "Revenu mensuel récurrent (actifs + en retard)",
        variation: 0.027,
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

  return (
    <div className="admin-page flex flex-col gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div>
          <h2 className="m-0 text-[22px] font-extrabold tracking-tight text-[#263746]">
            Contrats
          </h2>
          <p className="m-0 mt-1 text-[13px] font-medium text-slate-600">
            Offres souscrites par les entreprises inscrites sur GIE
          </p>
        </div>
        {data.demo ? <FinanceDemoBadge /> : null}
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {kpis.map((kpi, index) => (
          <KpiCard key={kpi.id} kpi={kpi} index={index} />
        ))}
      </div>

      <Panel
        title="Liste des contrats"
        action={
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
            {filtres.length}
          </span>
        }
      >
        <div className="mb-3 flex flex-wrap gap-2">
          {STATUTS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStatut(s.id)}
              className={cn(
                "rounded-md px-2.5 py-1 text-[12px] font-semibold transition",
                statut === s.id
                  ? "bg-[#263746] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200",
              )}
            >
              {s.label}
            </button>
          ))}
          <span className="mx-1 hidden h-6 w-px bg-slate-200 sm:inline-block" />
          {OFFRES.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => setOffre(o.id)}
              className={cn(
                "rounded-md px-2.5 py-1 text-[12px] font-semibold transition",
                offre === o.id
                  ? "bg-[#557C91] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200",
              )}
            >
              {o.label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-2 py-2 font-semibold">Entreprise</th>
                <th className="px-2 py-2 font-semibold">Offre</th>
                <th className="px-2 py-2 font-semibold">Statut</th>
                <th className="px-2 py-2 font-semibold">MRR</th>
                <th className="px-2 py-2 font-semibold">Début</th>
                <th className="px-2 py-2 font-semibold">Prochain paiement</th>
              </tr>
            </thead>
            <tbody>
              {filtres.map((c) => (
                <tr key={c.id} className="border-b border-slate-100">
                  <td className="px-2 py-2.5 font-semibold text-slate-800">
                    {c.entreprise}
                  </td>
                  <td className="px-2 py-2.5 text-slate-600">{c.offreLabel}</td>
                  <td className="px-2 py-2.5">
                    <span
                      className={cn(
                        "inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ring-1",
                        BADGE[c.statut],
                      )}
                    >
                      {LABEL_STATUT[c.statut]}
                    </span>
                  </td>
                  <td className="px-2 py-2.5 tabular-nums text-slate-800">
                    {c.mrr
                      ? formatMoney(c.mrr, data.devise, { compact: false })
                      : "—"}
                  </td>
                  <td className="px-2 py-2.5 text-slate-600">{c.debut}</td>
                  <td className="px-2 py-2.5 text-slate-600">
                    {c.prochainPaiement || "—"}
                  </td>
                </tr>
              ))}
              {filtres.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-2 py-8 text-center text-slate-500"
                  >
                    Aucun contrat pour ces filtres.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
