import React from "react";
import { Link } from "react-router-dom";
import {
  Building2,
  CheckCircle2,
  ChevronRight,
  FileClock,
  Inbox,
  Network,
  Power,
} from "lucide-react";
import Panel from "./Panel";
import StatTile from "./StatTile";

const REGLAGES = {
  entreprises: { Icone: Building2, ton: "marque" },
  actives: { Icone: Power, ton: "vert" },
  filiales: { Icone: Network, ton: "bleu" },
  demandes: { Icone: Inbox, ton: "orange" },
};

/** Chiffres clés de la plateforme GIE + dossiers d'entreprises à examiner. */
export default function VuePlateforme({
  tuiles,
  demandes,
  demandesEnAttente,
  lienTout,
  lienDemande,
  onNavigate,
  delay = 0,
  className,
}) {
  return (
    <Panel
      title="Vue plateforme GIE"
      delay={delay}
      className={className}
      action={
        <Link
          to={lienTout}
          className="group inline-flex items-center gap-0.5 text-[12px] font-semibold text-[var(--Couleurs-Primaire-900,#557C91)] no-underline hover:underline"
        >
          Voir tout
          <ChevronRight
            size={14}
            aria-hidden
            className="transition-transform duration-300 group-hover:translate-x-0.5"
          />
        </Link>
      }
    >
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {tuiles.map((t) => (
          <StatTile
            key={t.id}
            Icone={REGLAGES[t.id].Icone}
            ton={REGLAGES[t.id].ton}
            valeur={t.valeur}
            label={t.label}
            aide={t.aide}
            onOpen={() => onNavigate(t.to)}
          />
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <h3 className="m-0 flex items-center gap-1.5 text-[12px] font-bold text-slate-700">
          <FileClock size={14} aria-hidden />
          Dossiers à examiner
        </h3>
        {demandesEnAttente ? (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
            {demandesEnAttente}
          </span>
        ) : null}
      </div>

      {demandes.length === 0 ? (
        <div className="mt-2 flex flex-col items-center gap-1 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-5 text-center">
          <span className="grid size-9 place-items-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 size={18} aria-hidden />
          </span>
          <p className="m-0 text-[12px] font-semibold text-slate-600">
            Tout est à jour
          </p>
          <p className="m-0 text-[11px] text-slate-400">
            Aucun dossier d'entreprise n'attend votre validation.
          </p>
        </div>
      ) : (
        <ul className="m-0 mt-2 list-none space-y-1.5 p-0">
          {demandes.slice(0, 3).map((d) => (
            <li key={d.id}>
              <button
                type="button"
                onClick={() => onNavigate(lienDemande(d.id))}
                className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-100 bg-white px-3 py-2 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-slate-200 hover:shadow-md"
              >
                <span className="min-w-0">
                  <strong className="block truncate text-[12px] text-slate-800">
                    {d.companyName}
                  </strong>
                  <span className="block truncate text-[11px] text-slate-500">
                    {[d.contactName, d.contactEmail].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <ChevronRight
                  size={16}
                  aria-hidden
                  className="shrink-0 text-slate-300 transition-all duration-300 group-hover:translate-x-0.5 group-hover:text-slate-500"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
