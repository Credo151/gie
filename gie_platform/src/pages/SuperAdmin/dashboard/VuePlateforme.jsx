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
import { COMPANY_TYPE_LABELS } from "../../../constants/companyTypes";
import Panel from "./Panel";
import StatTile from "./StatTile";

const REGLAGES = {
  entreprises: { Icone: Building2, ton: "marque" },
  actives: { Icone: Power, ton: "vert" },
  filiales: { Icone: Network, ton: "bleu" },
  demandes: { Icone: Inbox, ton: "orange" },
};

const DOSSIERS_VISIBLES = 6;

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** Chiffres clés de la plateforme GIE + dossiers d'entreprises à examiner. */
export default function VuePlateforme({
  tuiles,
  demandes,
  demandesEnAttente,
  lienDemandes,
  lienDemande,
  onNavigate,
}) {
  const visibles = demandes.slice(0, DOSSIERS_VISIBLES);
  const reste = Math.max(demandesEnAttente - visibles.length, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {tuiles.map((t, index) => (
          <StatTile
            key={t.id}
            Icone={REGLAGES[t.id].Icone}
            ton={REGLAGES[t.id].ton}
            valeur={t.valeur}
            label={t.label}
            aide={t.aide}
            delay={index * 70}
            onOpen={() => onNavigate(t.to)}
          />
        ))}
      </div>

      <Panel
        title="Dossiers à examiner"
        action={
          <Link
            to={lienDemandes}
            className="group inline-flex items-center gap-0.5 text-sm font-bold text-black no-underline underline underline-offset-2"
          >
            Toutes les demandes
            <ChevronRight
              size={14}
              aria-hidden
              className="transition-transform duration-300 group-hover:translate-x-0.5"
            />
          </Link>
        }
        bodyClassName="px-0 pb-2"
      >
        <div className="mb-2 flex items-center gap-2 px-4">
          <FileClock size={16} aria-hidden className="text-black" />
          <p className="m-0 text-sm font-medium text-black">
            {demandesEnAttente
              ? `${demandesEnAttente} demande${demandesEnAttente > 1 ? "s" : ""} en attente de réponse`
              : "Aucun dossier en attente"}
          </p>
          {demandesEnAttente ? (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
              {demandesEnAttente}
            </span>
          ) : null}
        </div>

        {demandes.length === 0 ? (
          <div className="mx-4 mb-2 flex flex-col items-center gap-1 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
            <span className="grid size-9 place-items-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 size={18} aria-hidden />
            </span>
            <p className="m-0 text-sm font-bold text-black">Tout est à jour</p>
            <p className="m-0 text-sm font-medium text-black">
              Aucun dossier d'entreprise n'attend votre validation.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm text-black">
              <thead>
                <tr className="text-[13px] font-bold text-black">
                  <th className="px-4 py-2 font-semibold">Entreprise</th>
                  <th className="px-3 py-2 font-semibold">Contact</th>
                  <th className="px-3 py-2 font-semibold">Lieu</th>
                  <th className="px-3 py-2 font-semibold">Reçue</th>
                  <th className="w-8 px-4 py-2" />
                </tr>
              </thead>
              <tbody>
                {visibles.map((d) => (
                  <tr
                    key={d.id}
                    tabIndex={0}
                    onClick={() => onNavigate(lienDemande(d.id))}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") onNavigate(lienDemande(d.id));
                    }}
                    className="cursor-pointer border-t border-slate-100 transition-colors hover:bg-[#f4f7f9]"
                  >
                    <td className="px-4 py-3">
                      <strong className="block text-[15px] font-bold text-black">
                        {d.companyName || "—"}
                      </strong>
                      <span className="mt-0.5 block text-sm font-medium text-black">
                        {COMPANY_TYPE_LABELS[d.companyType] || "Autonome"}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span className="block font-bold text-black">
                        {d.contactName || "—"}
                      </span>
                      <span className="mt-0.5 block text-sm font-medium text-black">
                        {d.contactEmail || "—"}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-medium text-black">
                      {[d.city, d.country].filter(Boolean).join(", ") || "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 font-medium text-black">
                      {formatDate(d.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-black">
                      <ChevronRight size={16} aria-hidden />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {reste > 0 ? (
              <p className="m-0 border-t border-slate-100 px-4 py-2.5 text-sm font-medium text-black">
                et {reste} autre{reste > 1 ? "s" : ""} dossier{reste > 1 ? "s" : ""} dans{" "}
                <Link
                  to={lienDemandes}
                  className="font-bold text-black underline underline-offset-2"
                >
                  Toutes les demandes
                </Link>
              </p>
            ) : null}
          </div>
        )}
      </Panel>
    </div>
  );
}
