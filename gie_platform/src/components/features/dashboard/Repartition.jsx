import React, { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { cn } from "@/lib/utils";
import { useLanguage } from "../../../i18n/LanguageContext";

const COULEURS = ["#263746", "#557C91", "#8fb0c0", "#c3d4dc", "#dfe7ec"];

/**
 * Répartition d'un total en parts : anneau + liste (`anneau`) ou liste seule (`barres`).
 * `donnees` : [{ nom, valeur, couleur? }]. `unite` : nom du total (« employés »…).
 * Survoler une part ou une ligne affiche sa valeur au centre de l'anneau.
 */
export default function Repartition({
  donnees,
  unite = "",
  variante = "anneau",
  vide = "Aucune donnée pour le moment.",
}) {
  const { tr } = useLanguage();
  const [actif, setActif] = useState(null);
  const total = donnees.reduce((somme, d) => somme + d.valeur, 0);

  if (total === 0) {
    return <p className="m-0 py-8 text-center text-[12px] text-slate-500">{tr(vide)}</p>;
  }

  const couleur = (d, i) => d.couleur || COULEURS[i % COULEURS.length];
  const courant = actif === null ? null : donnees[actif];

  return (
    <div className="flex flex-col gap-3">
      {variante === "anneau" ? (
        <div className="relative mx-auto h-40 w-full max-w-[200px]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={donnees}
                dataKey="valeur"
                nameKey="nom"
                innerRadius="68%"
                outerRadius="96%"
                paddingAngle={donnees.filter((d) => d.valeur > 0).length > 1 ? 3 : 0}
                cornerRadius={5}
                stroke="none"
                animationDuration={900}
                onMouseEnter={(_, i) => setActif(i)}
                onMouseLeave={() => setActif(null)}
              >
                {donnees.map((d, i) => (
                  <Cell
                    key={d.nom}
                    fill={couleur(d, i)}
                    fillOpacity={actif === null || actif === i ? 1 : 0.3}
                    style={{ cursor: "pointer", transition: "fill-opacity 200ms" }}
                  />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
            <span className="text-[20px] font-extrabold leading-none tabular-nums text-[var(--Couleurs-Primaire-950,#263746)]">
              {courant ? courant.valeur : total}
            </span>
            <span className="mt-1 max-w-full truncate text-[11px] font-semibold text-slate-500">
              {courant ? tr(courant.nom) : tr(unite)}
            </span>
          </div>
        </div>
      ) : (
        <p className="m-0 text-[12px] text-slate-500">
          <strong className="text-[16px] font-extrabold tabular-nums text-[var(--Couleurs-Primaire-950,#263746)]">
            {total}
          </strong>{" "}
          {unite}
        </p>
      )}

      <ul className="m-0 list-none space-y-1 p-0">
        {donnees.map((d, i) => {
          const part = total ? (d.valeur / total) * 100 : 0;
          return (
            <li
              key={d.nom}
              onMouseEnter={() => setActif(i)}
              onMouseLeave={() => setActif(null)}
              className={cn(
                "rounded-lg px-2 py-1.5 transition-all duration-200",
                actif === i ? "bg-slate-50 shadow-sm" : "",
                actif !== null && actif !== i ? "opacity-50" : "",
              )}
            >
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="flex min-w-0 items-center gap-2 text-slate-600">
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: couleur(d, i) }}
                  />
                  <span className="truncate">{tr(d.nom)}</span>
                </span>
                <span className="shrink-0 font-bold tabular-nums text-slate-800">
                  {d.valeur}
                  <span className="ml-1.5 font-medium text-slate-400">{Math.round(part)} %</span>
                </span>
              </div>
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full transition-[width] duration-700 ease-out"
                  style={{ width: `${part}%`, background: couleur(d, i) }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
