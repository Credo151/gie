import React, { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import KpiCard from "../dashboard/KpiCard";
import Panel from "../dashboard/Panel";
import { formatMoney, formatMoneyParts } from "../dashboard/formatters";
import FinanceDemoBadge from "./FinanceDemoBadge";
import useGieFinanceData from "./useGieFinanceData";

const SEGMENTS = [
  { id: "toutes", label: "Toutes" },
  { id: "payee", label: "Payées" },
  { id: "impayee", label: "Impayées" },
  { id: "retard", label: "En retard" },
];

const BADGE = {
  payee: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  impayee: "bg-amber-50 text-amber-900 ring-amber-200",
};

export default function FinancesFactures() {
  const { data, loading } = useGieFinanceData();
  const [segment, setSegment] = useState("toutes");

  const factures = data?.factures || [];
  const filtres = useMemo(() => {
    if (segment === "payee") return factures.filter((f) => f.statut === "payee");
    if (segment === "impayee") return factures.filter((f) => f.statut === "impayee");
    if (segment === "retard") return factures.filter((f) => f.enRetard);
    return factures;
  }, [factures, segment]);

  const kpis = useMemo(() => {
    if (!data) return [];
    const t = data.totaux;
    return [
      {
        id: "resultat",
        titre: "Payées",
        ...formatMoneyParts(t.montantPaye, data.devise),
        montant: t.montantPaye,
        devise: data.devise,
        detail: `${t.facturesPayees} facture${t.facturesPayees > 1 ? "s" : ""} encaissée${t.facturesPayees > 1 ? "s" : ""}`,
        variation: 0.08,
      },
      {
        id: "creances",
        titre: "Impayées",
        ...formatMoneyParts(t.montantImpaye, data.devise),
        montant: t.montantImpaye,
        devise: data.devise,
        detail: `${t.facturesImpayees} ouverte${t.facturesImpayees > 1 ? "s" : ""} · ${t.facturesRetard} en retard`,
        variation: -0.05,
        inverse: true,
      },
      {
        id: "ca",
        titre: "En retard",
        ...formatMoneyParts(t.montantRetard, data.devise),
        montant: t.montantRetard,
        devise: data.devise,
        detail: "Échéance dépassée — priorité de recouvrement",
        variation: -0.03,
        inverse: true,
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
            Factures
          </h2>
          <p className="m-0 mt-1 text-[13px] font-medium text-slate-600">
            Facturation plateforme GIE — payées, impayées et retards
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
        title="Factures plateforme"
        action={
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
            {filtres.length}
          </span>
        }
      >
        <div className="mb-3 flex flex-wrap gap-2">
          {SEGMENTS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSegment(s.id)}
              className={cn(
                "rounded-md px-2.5 py-1 text-[12px] font-semibold transition",
                segment === s.id
                  ? "bg-[#263746] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-2 py-2 font-semibold">N°</th>
                <th className="px-2 py-2 font-semibold">Entreprise</th>
                <th className="px-2 py-2 font-semibold">Montant</th>
                <th className="px-2 py-2 font-semibold">Statut</th>
                <th className="px-2 py-2 font-semibold">Émise</th>
                <th className="px-2 py-2 font-semibold">Échéance</th>
                <th className="px-2 py-2 font-semibold">Payée le</th>
              </tr>
            </thead>
            <tbody>
              {filtres.map((f) => (
                <tr key={f.id} className="border-b border-slate-100">
                  <td className="px-2 py-2.5 font-semibold tabular-nums text-slate-800">
                    {f.numero}
                  </td>
                  <td className="px-2 py-2.5 text-slate-700">{f.entreprise}</td>
                  <td className="px-2 py-2.5 tabular-nums text-slate-800">
                    {formatMoney(f.montant, data.devise, { compact: false })}
                  </td>
                  <td className="px-2 py-2.5">
                    <span
                      className={cn(
                        "inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ring-1",
                        BADGE[f.statut],
                      )}
                    >
                      {f.statut === "payee" ? "Payée" : f.enRetard ? "En retard" : "Impayée"}
                    </span>
                  </td>
                  <td className="px-2 py-2.5 text-slate-600">{f.emiseLe}</td>
                  <td className="px-2 py-2.5 text-slate-600">{f.echeance}</td>
                  <td className="px-2 py-2.5 text-slate-600">{f.payeeLe || "—"}</td>
                </tr>
              ))}
              {filtres.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-2 py-8 text-center text-slate-500"
                  >
                    Aucune facture pour ce filtre.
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
