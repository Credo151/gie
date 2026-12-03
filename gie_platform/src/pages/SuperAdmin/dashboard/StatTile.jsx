import React from "react";
import { cn } from "@/lib/utils";
import useCountUp from "../../../hooks/useCountUp";

/** Dégradés d'icône, écrits en entier pour que Tailwind les détecte. */
const STAT_TONS = {
  marque: "bg-linear-to-br from-[#6b97ad] to-[#3f6377] shadow-[#557C91]/40",
  vert: "bg-linear-to-br from-emerald-400 to-emerald-600 shadow-emerald-500/40",
  bleu: "bg-linear-to-br from-sky-400 to-indigo-500 shadow-sky-500/40",
  orange: "bg-linear-to-br from-amber-400 to-orange-500 shadow-amber-500/40",
  rouge: "bg-linear-to-br from-rose-400 to-rose-600 shadow-rose-500/40",
};

/**
 * Petite tuile chiffrée : icône en dégradé, nombre animé, libellé et aide.
 * Cliquable si `onOpen` est fourni (`actif` met la tuile en évidence).
 */
export default function StatTile({
  Icone,
  ton = "marque",
  valeur,
  label,
  aide,
  onOpen,
  actif = false,
  delay = 0,
  className,
}) {
  const nombre = useCountUp(typeof valeur === "number" ? valeur : NaN, 800);
  const Racine = onOpen ? "button" : "div";

  return (
    <Racine
      {...(onOpen ? { type: "button", onClick: onOpen, "aria-pressed": actif } : {})}
      style={{ "--rise-delay": `${delay}ms` }}
      className={cn(
        "admin-rise group relative flex min-w-0 items-center gap-3 overflow-hidden rounded-xl border bg-linear-to-br from-white to-slate-50 p-3 text-left shadow-sm transition-all duration-300",
        actif ? "border-[#557C91]/60 ring-2 ring-[#557C91]/15" : "border-slate-200/70",
        onOpen &&
          "cursor-pointer hover:-translate-y-0.5 hover:border-[#557C91]/40 hover:shadow-md",
        className,
      )}
    >
      <span
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-xl text-white shadow-lg transition-transform duration-300",
          onOpen && "group-hover:-rotate-6 group-hover:scale-110",
          STAT_TONS[ton],
        )}
      >
        {Icone ? React.createElement(Icone, { size: 18, "aria-hidden": true }) : null}
      </span>
      <span className="min-w-0">
        <span className="block text-[22px] font-extrabold leading-none tabular-nums text-black">
          {typeof valeur === "number" ? Math.round(nombre) : "—"}
        </span>
        <span className="mt-1 block text-[14px] font-bold leading-tight text-black">
          {label}
        </span>
        {aide ? (
          <span className="mt-0.5 block text-[13px] font-medium leading-snug text-black">
            {aide}
          </span>
        ) : null}
      </span>
      {onOpen ? (
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-[3px] origin-left scale-x-0 bg-linear-to-r from-[#6b97ad] to-[#3f6377] transition-transform duration-500 group-hover:scale-x-100"
        />
      ) : null}
    </Racine>
  );
}
