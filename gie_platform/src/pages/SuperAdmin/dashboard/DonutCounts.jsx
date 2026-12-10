import React, { useMemo, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { formatNumber } from "./formatters";

const COLORS = ["#263746", "#557C91", "#8fb0c0", "#f59e0b", "#10b981", "#c3d4dc"];

export default function DonutCounts({
  items = [],
  totalLabel = "Total",
  emptyLabel = "Aucune donnee",
}) {
  const [activeIndex, setActiveIndex] = useState(-1);

  const normalizedItems = useMemo(
    () =>
      items
        .map((item) => ({
          ...item,
          valeur: Number(item?.valeur) || 0,
        }))
        .filter((item) => item.valeur > 0),
    [items],
  );

  const total = normalizedItems.reduce((sum, item) => sum + item.valeur, 0);
  const activeItem = activeIndex >= 0 ? normalizedItems[activeIndex] : null;

  if (!normalizedItems.length || total === 0) {
    return (
      <div className="flex min-h-[220px] items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm font-medium text-slate-500">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="relative mx-auto h-56 w-full max-w-[320px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={normalizedItems}
              dataKey="valeur"
              nameKey="nom"
              innerRadius="66%"
              outerRadius="92%"
              paddingAngle={3}
              cornerRadius={6}
              stroke="none"
              animationDuration={900}
              onMouseEnter={(_, index) => setActiveIndex(index)}
              onMouseLeave={() => setActiveIndex(-1)}
            >
              {normalizedItems.map((item, index) => (
                <Cell
                  key={item.nom}
                  fill={COLORS[index % COLORS.length]}
                  fillOpacity={
                    activeIndex === -1 || activeIndex === index ? 1 : 0.32
                  }
                  style={{ cursor: "pointer", transition: "fill-opacity 160ms ease" }}
                />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
          <span className="max-w-full truncate text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
            {activeItem ? activeItem.nom : totalLabel}
          </span>
          <strong className="mt-1 text-3xl font-extrabold tabular-nums text-[#263746]">
            {formatNumber(activeItem ? activeItem.valeur : total)}
          </strong>
        </div>
      </div>

      <ul className="m-0 list-none space-y-2 p-0">
        {normalizedItems.map((item, index) => {
          const percentage = total > 0 ? (item.valeur / total) * 100 : 0;
          const isActive = activeIndex === index;

          return (
            <li
              key={item.nom}
              onMouseEnter={() => setActiveIndex(index)}
              onMouseLeave={() => setActiveIndex(-1)}
              className={`rounded-xl border px-3 py-2 transition-colors ${
                isActive
                  ? "border-slate-300 bg-slate-50 shadow-sm"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-slate-700">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: COLORS[index % COLORS.length] }}
                  />
                  <span className="truncate">{item.nom}</span>
                </span>
                <span className="shrink-0 text-sm font-bold tabular-nums text-slate-900">
                  {formatNumber(item.valeur)}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3 text-xs font-medium text-slate-500">
                <span>{Math.round(percentage)} %</span>
                <span>{formatNumber(total)} au total</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full transition-[width] duration-300"
                  style={{
                    width: `${percentage}%`,
                    backgroundColor: COLORS[index % COLORS.length],
                  }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
