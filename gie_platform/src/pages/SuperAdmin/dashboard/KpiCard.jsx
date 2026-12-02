import React from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  HandCoins,
  Landmark,
  PiggyBank,
  TrendingUp,
} from "lucide-react";
import { cn } from "@/lib/utils";
import useCountUp from "../../../hooks/useCountUp";
import { formatMoneyParts, formatPercent } from "./formatters";

/** Classes écrites en entier pour que Tailwind les détecte. */
const TONES = {
  ca: {
    Icone: TrendingUp,
    pastille: "bg-linear-to-br from-[#6b97ad] to-[#3f6377] shadow-[#557C91]/40",
    halo: "bg-[#557C91]",
    barre: "bg-linear-to-r from-[#6b97ad] to-[#3f6377]",
  },
  resultat: {
    Icone: PiggyBank,
    pastille: "bg-linear-to-br from-emerald-400 to-emerald-600 shadow-emerald-500/40",
    halo: "bg-emerald-500",
    barre: "bg-linear-to-r from-emerald-400 to-emerald-600",
  },
  tresorerie: {
    Icone: Landmark,
    pastille: "bg-linear-to-br from-sky-400 to-indigo-500 shadow-sky-500/40",
    halo: "bg-sky-500",
    barre: "bg-linear-to-r from-sky-400 to-indigo-500",
  },
  creances: {
    Icone: HandCoins,
    pastille: "bg-linear-to-br from-amber-400 to-orange-500 shadow-amber-500/40",
    halo: "bg-amber-500",
    barre: "bg-linear-to-r from-amber-400 to-orange-500",
  },
};

/**
 * Indicateur clé : icône colorée, montant qui défile, explication simple et
 * évolution sur un an. `inverse` : une baisse est une bonne nouvelle.
 */
export default function KpiCard({ kpi, index = 0 }) {
  const { id, titre, nombre, unite, montant, devise, detail, variation, inverse } = kpi;
  const tone = TONES[id] || TONES.ca;
  const { Icone } = tone;
  const anime = useCountUp(typeof montant === "number" ? montant : NaN);
  const affiche =
    typeof montant === "number"
      ? formatMoneyParts(anime, devise)
      : { nombre, unite };

  const hasVariation = typeof variation === "number" && variation !== 0;
  const positif = hasVariation && (inverse ? variation < 0 : variation > 0);
  const Fleche = variation > 0 ? ArrowUpRight : ArrowDownRight;

  return (
    <article
      className="admin-rise group relative flex min-w-0 flex-col gap-3 overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.05),0_10px_24px_-12px_rgba(16,24,40,0.14)] transition-all duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_2px_4px_rgba(16,24,40,0.06),0_20px_36px_-14px_rgba(16,24,40,0.24)]"
      style={{ "--rise-delay": `${index * 80}ms` }}
    >
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute -right-10 -top-10 size-32 rounded-full opacity-[0.10] blur-2xl transition-opacity duration-500 group-hover:opacity-25",
          tone.halo,
        )}
      />

      <div className="relative flex items-center gap-3">
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-xl text-white shadow-lg transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110",
            tone.pastille,
          )}
        >
          <Icone size={20} aria-hidden />
        </span>
        <h3 className="m-0 min-w-0 truncate text-[13px] font-bold text-slate-600">
          {titre}
        </h3>
      </div>

      <div className="relative flex flex-wrap items-baseline gap-x-1.5">
        <span className="text-[24px] font-extrabold leading-tight tabular-nums text-[var(--Couleurs-Primaire-950,#263746)]">
          {affiche.nombre}
        </span>
        {affiche.unite ? (
          <span className="text-[12px] font-semibold text-slate-500">
            {affiche.unite}
          </span>
        ) : null}
      </div>

      <p className="relative m-0 text-[12px] leading-snug text-slate-500">
        {detail}
      </p>

      {hasVariation ? (
        <span
          className={cn(
            "relative inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-bold",
            positif
              ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
              : "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
          )}
        >
          <Fleche size={14} aria-hidden />
          {variation > 0 ? "+" : "−"}
          {formatPercent(Math.abs(variation))} sur un an
        </span>
      ) : null}

      <span
        aria-hidden
        className={cn(
          "absolute inset-x-0 bottom-0 h-[3px] origin-left scale-x-0 transition-transform duration-500 ease-out group-hover:scale-x-100",
          tone.barre,
        )}
      />
    </article>
  );
}
