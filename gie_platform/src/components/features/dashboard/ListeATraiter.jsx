import React from "react";
import { AlertTriangle, CheckCircle2, ChevronRight, Clock, Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "../../../i18n/LanguageContext";

/** Classes écrites en entier pour que Tailwind les détecte. */
const NIVEAUX = {
  danger: {
    Icone: AlertTriangle,
    pastille: "bg-linear-to-br from-rose-400 to-rose-600 shadow-rose-500/30",
    carte: "hover:border-rose-200 hover:bg-rose-50/40",
  },
  warning: {
    Icone: Clock,
    pastille: "bg-linear-to-br from-amber-400 to-orange-500 shadow-amber-500/30",
    carte: "hover:border-amber-200 hover:bg-amber-50/40",
  },
  info: {
    Icone: Info,
    pastille: "bg-linear-to-br from-sky-400 to-indigo-500 shadow-sky-500/30",
    carte: "hover:border-sky-200 hover:bg-sky-50/40",
  },
};

/** Points qui demandent une action : chaque ligne ouvre la page concernée. */
export default function ListeATraiter({ elements, onOuvrir }) {
  const { tr } = useLanguage();
  if (!elements.length) {
    return (
      <div className="flex flex-col items-center gap-2 px-2 py-8 text-center">
        <span className="grid size-11 place-items-center rounded-2xl bg-emerald-50 text-emerald-500">
          <CheckCircle2 size={22} aria-hidden />
        </span>
        <p className="m-0 text-[12px] font-semibold text-slate-600">{tr("Rien à traiter")}</p>
        <p className="m-0 text-[11px] text-slate-400">
          {tr("Les demandes en attente apparaîtront ici.")}
        </p>
      </div>
    );
  }

  return (
    <ul className="m-0 list-none space-y-2 p-0">
      {elements.map((el) => {
        const { Icone, pastille, carte } = NIVEAUX[el.niveau] || NIVEAUX.info;
        return (
          <li key={el.id}>
            {/* div role="button" : le CSS global des <button> écraserait les classes Tailwind. */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => onOuvrir(el.cible)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onOuvrir(el.cible);
                }
              }}
              className={cn(
                "group flex w-full cursor-pointer items-center gap-3 rounded-xl border border-slate-100 bg-white p-2.5 text-left transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md focus-visible:border-[#557C91]",
                carte,
              )}
            >
              <span
                className={cn(
                  "grid size-9 shrink-0 place-items-center rounded-xl text-white shadow-md transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6",
                  pastille,
                )}
              >
                <Icone size={16} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <strong className="block truncate text-[12px] text-slate-800">{tr(el.titre)}</strong>
                <span className="block truncate text-[11px] text-slate-500">{tr(el.detail)}</span>
              </span>
              <ChevronRight
                size={16}
                aria-hidden
                className="shrink-0 text-slate-300 transition-all duration-300 group-hover:translate-x-0.5 group-hover:text-slate-500"
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
