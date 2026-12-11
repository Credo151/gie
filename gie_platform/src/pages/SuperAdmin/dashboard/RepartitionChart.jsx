import React, { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { cn } from "@/lib/utils";
import { formatMoneyParts } from "./formatters";

const COULEURS = ["#263746", "#557C91", "#8fb0c0", "#c3d4dc", "#dfe7ec"];

/** Anneau interactif : survoler une part ou une ligne affiche son montant au centre. */
export default function RepartitionChart({
  repartition,
  total,
  devise,
  totalLabel = "Total des dépenses",
}) {
  const [actif, setActif] = useState(null);

  const courant = actif === null ? null : repartition[actif];
  const centre = formatMoneyParts(courant ? courant.valeur : total, devise);

  return (
    <div className="flex flex-col gap-4">
      <div className="relative mx-auto h-44 w-full max-w-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={repartition}
              dataKey="valeur"
              nameKey="nom"
              innerRadius="68%"
              outerRadius="96%"
              paddingAngle={3}
              cornerRadius={5}
              stroke="none"
              animationDuration={900}
              onMouseEnter={(_, i) => setActif(i)}
              onMouseLeave={() => setActif(null)}
            >
              {repartition.map((r, i) => (
                <Cell
                  key={r.nom}
                  fill={COULEURS[i]}
                  fillOpacity={actif === null || actif === i ? 1 : 0.3}
                  style={{ cursor: "pointer", transition: "fill-opacity 200ms" }}
                />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
          <span className="max-w-full truncate text-[11px] font-semibold text-slate-500">
            {courant ? courant.nom : totalLabel}
          </span>
          <span className="text-[14px] font-extrabold leading-tight tabular-nums text-[var(--Couleurs-Primaire-950,#263746)]">
            {centre.nombre}
          </span>
          <span className="text-[10px] font-semibold text-slate-400">{centre.unite}</span>
        </div>
      </div>

      <ul className="m-0 list-none space-y-1 p-0">
        {repartition.map((r, i) => {
          const part = total ? (r.valeur / total) * 100 : 0;
          return (
            <li
              key={r.nom}
              onMouseEnter={() => setActif(i)}
              onMouseLeave={() => setActif(null)}
              className={cn(
                "cursor-pointer rounded-lg px-2 py-1.5 transition-all duration-200",
                actif === i ? "bg-slate-50 shadow-sm" : "",
                actif !== null && actif !== i ? "opacity-50" : "",
              )}
            >
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="flex min-w-0 items-center gap-2 text-slate-600">
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: COULEURS[i] }}
                  />
                  <span className="truncate">{r.nom}</span>
                </span>
                <span className="shrink-0 font-bold text-slate-800">{Math.round(part)} %</span>
              </div>
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full transition-[width] duration-700 ease-out"
                  style={{ width: `${part}%`, background: COULEURS[i] }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
