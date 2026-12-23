import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import Panel from "../SuperAdmin/dashboard/Panel";
import { RH_BASE } from "../../constants/routes";
import {
  formatMontantDevise,
  getPayrollTaxSummary,
  NATURE_LABELS,
} from "../../services/impotsService";
import { SUBSIDIARY_CONTEXT_EVENT } from "../../services/subsidiaryContext";

const MOIS_COURTS = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."];
const NATURE_ORDRE = { impot: 0, cotisation: 1, retenue: 2 };

/**
 * Vue commune Charges sociales / Impôts sur salaires.
 * `part` = "patronal" (à la charge de l'employeur) ou "salarial" (retenu sur le salaire).
 */
export default function ImpotsPaieView({ part, titre, description, libelleTotal }) {
  const anneeCourante = new Date().getFullYear();
  const [annee, setAnnee] = useState(anneeCourante);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const charger = useCallback(() => {
    setLoading(true);
    setError("");
    getPayrollTaxSummary(annee)
      .then(setData)
      .catch((err) => {
        setData(null);
        setError(err.message || "Chargement impossible");
      })
      .finally(() => setLoading(false));
  }, [annee]);

  useEffect(() => {
    charger();
  }, [charger]);

  useEffect(() => {
    window.addEventListener(SUBSIDIARY_CONTEXT_EVENT, charger);
    return () => window.removeEventListener(SUBSIDIARY_CONTEXT_EVENT, charger);
  }, [charger]);

  const annees = useMemo(
    () => Array.from({ length: 5 }, (_, i) => anneeCourante - i),
    [anneeCourante],
  );

  const blocs = useMemo(() => {
    const totalKey = part === "patronal" ? "totalPatronal" : "totalSalarial";
    return (data?.devises || []).map((bloc) => ({
      ...bloc,
      rubriques: bloc.rubriques
        .filter((r) => r[totalKey] > 0)
        .sort(
          (a, b) =>
            (NATURE_ORDRE[a.nature] ?? 9) - (NATURE_ORDRE[b.nature] ?? 9) ||
            b[totalKey] - a[totalKey],
        ),
    }));
  }, [data, part]);

  return (
    <div className="flex flex-col gap-4 text-[13px]">
      <BreadcrumbTrail
        items={[
          { label: "Impôts", to: "/admin/impots/charges-sociales" },
          { label: titre, current: true },
        ]}
      />

      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="m-0 text-xl font-bold text-slate-900">{titre}</h1>
          <p className="m-0 mt-1 max-w-2xl text-[12px] text-slate-500">{description}</p>
        </div>
        <label className="flex items-center gap-2 text-[12px] font-semibold text-slate-600">
          Année
          <select
            className="app-native-select min-w-[7rem] rounded-lg border border-slate-300 bg-white py-1.5 pl-3 text-[13px] font-semibold text-slate-800"
            value={annee}
            onChange={(e) => setAnnee(Number(e.target.value))}
          >
            {annees.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
      </header>

      {error ? (
        <p
          role="alert"
          className="m-0 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700"
        >
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="h-40 animate-pulse rounded-2xl bg-white" aria-busy="true" />
      ) : !error && blocs.length === 0 ? (
        <Panel title={`Aucune donnée pour ${annee}`}>
          <p className="m-0 text-[13px] text-slate-600">
            Les montants viennent des bulletins de paie. Générez les bulletins de l’année dans{" "}
            <Link to={`${RH_BASE}/paie`} className="font-semibold">
              Ressources Humaines › Paie
            </Link>
            , avec les rubriques définies dans{" "}
            <Link to="/admin/parametres/configurations-fiscales" className="font-semibold">
              Paramètres › Configurations fiscales
            </Link>
            .
          </p>
        </Panel>
      ) : (
        blocs.map((bloc) => (
          <BlocDevise
            key={bloc.devise}
            bloc={bloc}
            part={part}
            libelleTotal={libelleTotal}
            plusieursDevises={blocs.length > 1}
          />
        ))
      )}
    </div>
  );
}

function BlocDevise({ bloc, part, libelleTotal, plusieursDevises }) {
  const fmt = (v) => formatMontantDevise(v, bloc.devise);
  const totalAnnee = bloc.totaux[part];
  const moisActifs = bloc.mois.filter((m) => m[part] > 0);
  const moyenne = moisActifs.length ? totalAnnee / moisActifs.length : 0;
  const tauxSurBrut = bloc.totaux.brut > 0 ? (totalAnnee / bloc.totaux.brut) * 100 : 0;
  const totalKey = part === "patronal" ? "totalPatronal" : "totalSalarial";

  return (
    <section className="flex flex-col gap-3">
      {plusieursDevises ? (
        <h2 className="m-0 text-[13px] font-bold uppercase tracking-wide text-slate-500">
          Devise {bloc.devise}
        </h2>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tuile label={libelleTotal} valeur={fmt(totalAnnee)} />
        <Tuile label="Moyenne par mois payé" valeur={fmt(moyenne)} />
        <Tuile label="Masse salariale brute" valeur={fmt(bloc.totaux.brut)} />
        <Tuile
          label="Poids sur le brut"
          valeur={`${tauxSurBrut.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`}
          detail={`${bloc.bulletins} bulletin${bloc.bulletins > 1 ? "s" : ""}`}
        />
      </div>

      {bloc.bulletinsSansDetail > 0 ? (
        <p className="m-0 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] font-medium text-amber-900">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {bloc.bulletinsSansDetail} bulletin{bloc.bulletinsSansDetail > 1 ? "s" : ""} sans détail
          des rubriques ne sont pas comptés. Recalculez-les depuis la page Paie.
        </p>
      ) : null}

      <Panel title="Détail par rubrique et par mois" bodyClassName="px-0 pb-0">
        {bloc.rubriques.length === 0 ? (
          <p className="m-0 px-4 pb-4 text-[13px] text-slate-600">
            Aucune rubrique de ce type dans les bulletins de l’année.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-[12px]">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="sticky left-0 z-10 bg-slate-50 px-4 py-2">Rubrique</th>
                  {MOIS_COURTS.map((m) => (
                    <th key={m} className="px-2 py-2 text-right">
                      {m}
                    </th>
                  ))}
                  <th className="px-4 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {bloc.rubriques.map((r) => (
                  <tr key={r.id} className="border-b border-slate-100">
                    <td className="sticky left-0 z-10 bg-white px-4 py-2">
                      <span className="block font-semibold text-slate-900">{r.nom}</span>
                      <span className="text-[11px] text-slate-500">
                        {NATURE_LABELS[r.nature] || r.nature}
                      </span>
                    </td>
                    {r[part].map((v, i) => (
                      <td
                        key={i}
                        className={`px-2 py-2 text-right tabular-nums ${v ? "text-slate-800" : "text-slate-300"}`}
                      >
                        {v ? v.toLocaleString("fr-FR", { maximumFractionDigits: 2 }) : "—"}
                      </td>
                    ))}
                    <td className="px-4 py-2 text-right font-bold tabular-nums text-slate-900">
                      {fmt(r[totalKey])}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 font-bold text-slate-900">
                  <td className="sticky left-0 z-10 bg-slate-50 px-4 py-2">Total</td>
                  {bloc.mois.map((m) => (
                    <td key={m.mois} className="px-2 py-2 text-right tabular-nums">
                      {m[part] ? m[part].toLocaleString("fr-FR", { maximumFractionDigits: 2 }) : "—"}
                    </td>
                  ))}
                  <td className="px-4 py-2 text-right tabular-nums">{fmt(totalAnnee)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Panel>
    </section>
  );
}

function Tuile({ label, valeur, detail }) {
  return (
    <div className="rounded-2xl border border-slate-200/70 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
      <p className="m-0 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="m-0 mt-1 text-lg font-bold tabular-nums text-slate-900">{valeur}</p>
      {detail ? <p className="m-0 mt-0.5 text-[11px] text-slate-500">{detail}</p> : null}
    </div>
  );
}
