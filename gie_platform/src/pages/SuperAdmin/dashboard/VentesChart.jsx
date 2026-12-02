import React, { useId, useMemo, useState } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn } from "@/lib/utils";
import { formatMoney, formatMoneyParts } from "./formatters";

const MOIS_COMPLETS = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

const SERIES = [
  { key: "produits", nom: "Ventes", couleur: "#557C91" },
  { key: "charges", nom: "Dépenses", couleur: "#b6c9d3" },
  { key: "resultat", nom: "Bénéfice", couleur: "#10b981" },
];

function formatAxe(valeur) {
  return Number(valeur).toLocaleString("fr-FR").replace(/\u202f/g, "\u00a0");
}

function InfoBulle({ active, payload, label, devise, mois }) {
  if (!active || !payload?.length) return null;
  const index = mois.findIndex((m) => m.mois === label);
  const ligne = mois[index];
  const marge = ligne?.produits ? Math.round((ligne.resultat / ligne.produits) * 100) : null;

  return (
    <div className="min-w-[200px] rounded-xl border border-slate-200/80 bg-white/95 p-3 text-[12px] shadow-[0_12px_32px_-8px_rgba(16,24,40,0.25)] backdrop-blur">
      <p className="m-0 mb-2 text-[12px] font-bold text-[var(--Couleurs-Primaire-950,#263746)]">
        {MOIS_COMPLETS[index] ?? label}
      </p>
      <ul className="m-0 list-none space-y-1.5 p-0">
        {SERIES.filter((s) => payload.some((p) => p.dataKey === s.key)).map((s) => {
          const p = payload.find((x) => x.dataKey === s.key);
          return (
            <li key={s.key} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-2 text-slate-600">
                <span
                  className="size-2 rounded-full"
                  style={{ background: s.couleur }}
                />
                {s.nom}
              </span>
              <strong className="tabular-nums text-slate-800">
                {formatMoney(p.value, devise, { compact: false })}
              </strong>
            </li>
          );
        })}
      </ul>
      {marge !== null ? (
        <p className="m-0 mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
          Le bénéfice représente{" "}
          <strong className="text-emerald-600">{marge} %</strong> des ventes ce mois-ci.
        </p>
      ) : null}
    </div>
  );
}

/** Histogramme Ventes / Dépenses + courbe de bénéfice. Les totaux servent de filtres. */
export default function VentesChart({ mois, devise }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [masquees, setMasquees] = useState([]);

  const totaux = useMemo(
    () =>
      Object.fromEntries(
        SERIES.map((s) => [s.key, mois.reduce((somme, m) => somme + m[s.key], 0)]),
      ),
    [mois],
  );

  const basculer = (cle) =>
    setMasquees((actuel) => {
      if (actuel.includes(cle)) return actuel.filter((c) => c !== cle);
      // On garde toujours au moins une série visible.
      return actuel.length >= SERIES.length - 1 ? actuel : [...actuel, cle];
    });

  const visible = (cle) => !masquees.includes(cle);

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {SERIES.map((s) => {
          const { nombre, unite } = formatMoneyParts(totaux[s.key], devise);
          const actif = visible(s.key);
          return (
            <button
              key={s.key}
              type="button"
              aria-pressed={actif}
              title={actif ? "Cliquer pour masquer" : "Cliquer pour afficher"}
              onClick={() => basculer(s.key)}
              className={cn(
                "flex min-w-0 cursor-pointer flex-col gap-0.5 rounded-xl border bg-slate-50/60 px-3 py-2 text-left transition-all duration-200 hover:-translate-y-px hover:bg-white hover:shadow-md",
                actif ? "border-slate-200/80" : "border-dashed border-slate-200 opacity-50",
              )}
            >
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                <span
                  className="size-2 rounded-full"
                  style={{ background: s.couleur }}
                />
                {s.nom} sur 12 mois
              </span>
              <span className="text-[15px] font-extrabold leading-tight tabular-nums text-[var(--Couleurs-Primaire-950,#263746)]">
                {nombre}{" "}
                <span className="text-[11px] font-semibold text-slate-500">{unite}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="min-h-64 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={mois}
            margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            barGap={3}
          >
            <defs>
              <linearGradient id={`${uid}-ventes`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6b97ad" />
                <stop offset="100%" stopColor="#3f6377" />
              </linearGradient>
              <linearGradient id={`${uid}-depenses`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#d3e0e6" />
                <stop offset="100%" stopColor="#aec3ce" />
              </linearGradient>
              <linearGradient id={`${uid}-benefice`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity={0.28} />
                <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5eaee" />
            <XAxis
              dataKey="mois"
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: "#64748b" }}
            />
            <YAxis
              tickFormatter={formatAxe}
              tickLine={false}
              axisLine={false}
              width={88}
              tick={{ fontSize: 11, fill: "#64748b" }}
            />
            <Tooltip
              cursor={{ fill: "rgba(85,124,145,0.08)", radius: 6 }}
              content={<InfoBulle devise={devise} mois={mois} />}
            />
            {visible("produits") ? (
              <Bar
                dataKey="produits"
                name="Ventes"
                fill={`url(#${uid}-ventes)`}
                radius={[5, 5, 0, 0]}
                maxBarSize={18}
                animationDuration={900}
              />
            ) : null}
            {visible("charges") ? (
              <Bar
                dataKey="charges"
                name="Dépenses"
                fill={`url(#${uid}-depenses)`}
                radius={[5, 5, 0, 0]}
                maxBarSize={18}
                animationDuration={900}
                animationBegin={150}
              />
            ) : null}
            {visible("resultat") ? (
              <Area
                type="monotone"
                dataKey="resultat"
                name="Bénéfice"
                stroke="#10b981"
                strokeWidth={2.5}
                fill={`url(#${uid}-benefice)`}
                dot={false}
                activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2, fill: "#10b981" }}
                animationDuration={1200}
                animationBegin={300}
              />
            ) : null}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
