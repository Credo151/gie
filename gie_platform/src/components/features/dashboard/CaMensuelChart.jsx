import React, { useId, useMemo } from "react";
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
import { useLanguage } from "../../../i18n/LanguageContext";

const MOIS_COMPLETS = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

const COMPACT = new Intl.NumberFormat("fr-FR", {
  notation: "compact",
  maximumFractionDigits: 1,
});

function entier(valeur) {
  return Math.round(Number(valeur) || 0)
    .toLocaleString("fr-FR")
    .replace(/\u202f/g, "\u00a0");
}

function InfoBulle({ active, payload, label, mois, unite, tr }) {
  if (!active || !payload?.length) return null;
  const index = mois.findIndex((m) => m.mois === label);
  const ligne = mois[index];
  const taux = ligne?.facture ? Math.round((ligne.encaisse / ligne.facture) * 100) : null;

  return (
    <div className="min-w-[190px] rounded-xl border border-slate-200/80 bg-white/95 p-3 text-[12px] shadow-[0_12px_32px_-8px_rgba(16,24,40,0.25)] backdrop-blur">
      <p className="m-0 mb-2 text-[12px] font-bold text-[var(--Couleurs-Primaire-950,#263746)]">
        {MOIS_COMPLETS[index] ? tr(MOIS_COMPLETS[index]) : label}
      </p>
      <ul className="m-0 list-none space-y-1.5 p-0">
        <li className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-2 text-slate-600">
            <span className="size-2 rounded-full bg-[#557C91]" />
            {tr("Facturé")}
          </span>
          <strong className="tabular-nums text-slate-800">
            {entier(ligne?.facture)} {unite}
          </strong>
        </li>
        <li className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-2 text-slate-600">
            <span className="size-2 rounded-full bg-emerald-500" />
            {tr("Encaissé")}
          </span>
          <strong className="tabular-nums text-slate-800">
            {entier(ligne?.encaisse)} {unite}
          </strong>
        </li>
      </ul>
      {taux !== null ? (
        <p className="m-0 mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
          <strong className="text-emerald-600">{taux} %</strong>
        </p>
      ) : null}
    </div>
  );
}

/** Facturé (histogramme) et encaissé (courbe) mois par mois, en HT. */
export default function CaMensuelChart({ mois, unite }) {
  const { tr } = useLanguage();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const moisTraduits = useMemo(
    () => mois.map((m) => ({ ...m, mois: tr(m.mois) })),
    [mois, tr],
  );
  const totaux = useMemo(
    () => ({
      facture: mois.reduce((somme, m) => somme + m.facture, 0),
      encaisse: mois.reduce((somme, m) => somme + m.encaisse, 0),
    }),
    [mois],
  );

  if (totaux.facture === 0) {
    return (
      <p className="m-0 py-10 text-center text-[12px] text-slate-500">
        {tr("Aucune facture émise cette année.")}
      </p>
    );
  }

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
            <span className="size-2 rounded-full bg-[#557C91]" />
            {tr("Facturé sur l'année")}
          </span>
          <span className="text-[15px] font-extrabold leading-tight tabular-nums text-[var(--Couleurs-Primaire-950,#263746)]">
            {entier(totaux.facture)}{" "}
            <span className="text-[11px] font-semibold text-slate-500">{unite}</span>
          </span>
        </div>
        <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
            <span className="size-2 rounded-full bg-emerald-500" />
            {tr("Encaissé sur l'année")}
          </span>
          <span className="text-[15px] font-extrabold leading-tight tabular-nums text-[var(--Couleurs-Primaire-950,#263746)]">
            {entier(totaux.encaisse)}{" "}
            <span className="text-[11px] font-semibold text-slate-500">{unite}</span>
          </span>
        </div>
      </div>

      <div className="min-h-56 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={moisTraduits} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id={`${uid}-facture`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6b97ad" />
                <stop offset="100%" stopColor="#3f6377" />
              </linearGradient>
              <linearGradient id={`${uid}-encaisse`} x1="0" y1="0" x2="0" y2="1">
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
              tickFormatter={(v) => COMPACT.format(v)}
              tickLine={false}
              axisLine={false}
              width={44}
              tick={{ fontSize: 11, fill: "#64748b" }}
            />
            <Tooltip
              cursor={{ fill: "rgba(85,124,145,0.08)", radius: 6 }}
              content={<InfoBulle mois={moisTraduits} unite={unite} tr={tr} />}
            />
            <Bar
              dataKey="facture"
              name={tr("Facturé")}
              fill={`url(#${uid}-facture)`}
              radius={[5, 5, 0, 0]}
              maxBarSize={22}
              animationDuration={900}
            />
            <Area
              type="monotone"
              dataKey="encaisse"
              name={tr("Encaissé")}
              stroke="#10b981"
              strokeWidth={2.5}
              fill={`url(#${uid}-encaisse)`}
              dot={false}
              activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2, fill: "#10b981" }}
              animationDuration={1200}
              animationBegin={200}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
