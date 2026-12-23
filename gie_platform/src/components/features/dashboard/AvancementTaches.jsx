import React from "react";
import { useLanguage } from "../../../i18n/LanguageContext";

const ETAPES = [
  { cle: "terminees", nom: "Terminées", couleur: "#10b981" },
  { cle: "enCours", nom: "En cours", couleur: "#f59e0b" },
  { cle: "aFaire", nom: "À faire", couleur: "#cbd5e1" },
];

/** Barre d'avancement des tâches de tous les projets : terminées, en cours, à faire. */
export default function AvancementTaches({ taches }) {
  const { tr } = useLanguage();
  const total = ETAPES.reduce((somme, e) => somme + (taches?.[e.cle] || 0), 0);
  if (total === 0) return null;
  const pourcent = Math.round(((taches.terminees || 0) / total) * 100);

  return (
    <div className="mt-3 border-t border-slate-100 pt-3">
      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[12px]">
        <span className="font-semibold text-slate-600">{tr("Avancement des tâches")}</span>
        <span className="font-bold tabular-nums text-slate-800">{pourcent} %</span>
      </div>
      <div
        role="img"
        aria-label={`${pourcent} %`}
        className="flex h-2 overflow-hidden rounded-full bg-slate-100"
      >
        {ETAPES.map((e) => (
          <span
            key={e.cle}
            title={`${tr(e.nom)} : ${taches[e.cle] || 0}`}
            className="h-full transition-[width] duration-700 ease-out"
            style={{ width: `${((taches[e.cle] || 0) / total) * 100}%`, background: e.couleur }}
          />
        ))}
      </div>
      <ul className="m-0 mt-2 flex list-none flex-wrap gap-x-3 gap-y-1 p-0 text-[11px] text-slate-500">
        {ETAPES.map((e) => (
          <li key={e.cle} className="flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ background: e.couleur }} />
            {tr(e.nom)}
            <strong className="tabular-nums text-slate-700">{taches[e.cle] || 0}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
