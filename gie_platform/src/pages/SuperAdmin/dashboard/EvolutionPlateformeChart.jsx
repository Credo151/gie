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
import { formatNumber } from "./formatters";

const SERIES = [
  { key: "inscriptions", label: "Inscriptions", color: "#557C91", type: "bar" },
  { key: "demandes", label: "Demandes", color: "#f59e0b", type: "bar" },
  { key: "traitees", label: "Traitees", color: "#10b981", type: "bar" },
  { key: "cumul", label: "Parc cumule", color: "#263746", type: "area" },
];

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) {
    return null;
  }

  return (
    <div className="min-w-[180px] rounded-xl border border-slate-200 bg-white p-3 text-sm">
      <p className="m-0 mb-2 font-semibold text-slate-900">{label}</p>
      <ul className="m-0 list-none space-y-1.5 p-0">
        {payload.map((entry) => (
          <li key={entry.dataKey} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-2 text-slate-600">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <strong className="tabular-nums text-slate-900">
              {formatNumber(entry.value)}
            </strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function EvolutionPlateformeChart({ mois = [] }) {
  const gradientId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [hiddenKeys, setHiddenKeys] = useState([]);

  const totals = useMemo(
    () =>
      SERIES.reduce((accumulator, series) => {
        accumulator[series.key] =
          series.key === "cumul"
            ? Number(mois[mois.length - 1]?.cumul) || 0
            : mois.reduce(
                (sum, item) => sum + (Number(item?.[series.key]) || 0),
                0,
              );
        return accumulator;
      }, {}),
    [mois],
  );

  const visibleCount = SERIES.length - hiddenKeys.length;

  function toggleSeries(key) {
    setHiddenKeys((current) => {
      if (current.includes(key)) {
        return current.filter((entry) => entry !== key);
      }

      if (visibleCount === 1) {
        return current;
      }

      return [...current, key];
    });
  }

  function isVisible(key) {
    return !hiddenKeys.includes(key);
  }

  if (!mois.length) {
    return (
      <div className="flex h-[320px] items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-sm font-medium text-slate-500">
        Aucune evolution disponible.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {SERIES.map((series) => {
          const active = isVisible(series.key);

          return (
            <button
              key={series.key}
              type="button"
              onClick={() => toggleSeries(series.key)}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? "border-slate-300 bg-white text-slate-700 shadow-sm"
                  : "border-slate-200 bg-slate-50 text-slate-400"
              }`}
              aria-pressed={active}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: active ? series.color : "#cbd5e1" }}
              />
              <span>{series.label}</span>
              <span className="tabular-nums text-slate-500">
                {formatNumber(totals[series.key])}
              </span>
            </button>
          );
        })}
      </div>

      <div className="h-[320px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={mois}
            margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
          >
            <defs>
              <linearGradient id={`platform-cumul-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#263746" stopOpacity={0.22} />
                <stop offset="100%" stopColor="#263746" stopOpacity={0.03} />
              </linearGradient>
            </defs>

            <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 6" vertical={false} />
            <XAxis
              dataKey="mois"
              tick={{ fill: "#64748b", fontSize: 11, fontWeight: 600 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              yAxisId="left"
              allowDecimals={false}
              tick={{ fill: "#94a3b8", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={34}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              allowDecimals={false}
              tick={{ fill: "#94a3b8", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={36}
            />
            <Tooltip
              content={<ChartTooltip />}
              cursor={{ fill: "rgba(85, 124, 145, 0.07)" }}
            />

            {isVisible("inscriptions") ? (
              <Bar
                yAxisId="left"
                dataKey="inscriptions"
                name="Inscriptions"
                fill="#557C91"
                radius={[4, 4, 0, 0]}
                maxBarSize={18}
              />
            ) : null}
            {isVisible("demandes") ? (
              <Bar
                yAxisId="left"
                dataKey="demandes"
                name="Demandes"
                fill="#f59e0b"
                radius={[4, 4, 0, 0]}
                maxBarSize={18}
              />
            ) : null}
            {isVisible("traitees") ? (
              <Bar
                yAxisId="left"
                dataKey="traitees"
                name="Traitees"
                fill="#10b981"
                radius={[4, 4, 0, 0]}
                maxBarSize={18}
              />
            ) : null}
            {isVisible("cumul") ? (
              <Area
                yAxisId="right"
                type="monotone"
                dataKey="cumul"
                name="Parc cumule"
                stroke="#263746"
                strokeWidth={2}
                fill={`url(#platform-cumul-${gradientId})`}
                dot={false}
                activeDot={{ r: 4 }}
              />
            ) : null}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
