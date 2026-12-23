import React from "react";
import { AlertCircle, Building2, Globe2, Landmark, MapPin, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { RH_BASE } from "../../../constants/routes";
import {
  setGroupScope,
  setScopeContext,
  setSubsidiaryContext,
} from "../../../services/subsidiaryContext";
import { useLanguage } from "../../../i18n/LanguageContext";

export const APERCU_SANTE_DASHBOARD = 3;

const SANTE = {
  ok: {
    label: "OK",
    ring: "ring-emerald-200",
    bg: "bg-emerald-50",
    text: "text-emerald-800",
    dot: "bg-emerald-500",
  },
  attention: {
    label: "Attention",
    ring: "ring-amber-200",
    bg: "bg-amber-50",
    text: "text-amber-900",
    dot: "bg-amber-500",
  },
  critique: {
    label: "Critique",
    ring: "ring-rose-200",
    bg: "bg-rose-50",
    text: "text-rose-800",
    dot: "bg-rose-500",
  },
  neutre: {
    label: "Neutre",
    ring: "ring-slate-200",
    bg: "bg-slate-50",
    text: "text-slate-700",
    dot: "bg-slate-400",
  },
};

/**
 * Vue groupe : siège + entreprises mères.
 * Vue mère : filiales pays.
 */
export default function GroupHealthPanel({
  entites = [],
  holdingNom = "",
  titre,
  deplie = false,
  onNavigate,
}) {
  const { tr, translateCountry, language } = useLanguage();
  if (!Array.isArray(entites) || entites.length === 0) return null;

  const visibles = deplie ? entites : entites.slice(0, APERCU_SANTE_DASHBOARD);

  const ouvrirEntite = (entite) => {
    if (entite.role === "siege") {
      setGroupScope();
      onNavigate?.(`${RH_BASE}/vue-groupe`);
      return;
    }
    if (entite.role === "mere") {
      setScopeContext({
        level: "mother",
        motherId: entite.motherId || entite.id,
        motherName: entite.nom,
        countryCodes: Array.isArray(entite.countryCodes) ? entite.countryCodes : [],
      });
      onNavigate?.(`${RH_BASE}/vue-groupe`);
      return;
    }
    if (entite.status !== "active") return;
    setSubsidiaryContext(entite.id, entite.nom, {
      country: entite.pays !== "Siège" ? entite.pays : "",
    });
    onNavigate?.(`/admin/parametres/entreprise/${entite.id}`);
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-[12px] leading-snug text-slate-500">
        {titre ||
          tr(
            `État de santé${holdingNom ? ` « ${holdingNom} »` : ""} — siège et entreprises mères en un coup d'œil.`,
          )}
      </p>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {visibles.map((entite) => {
          const tone = SANTE[entite.sante] || SANTE.neutre;
          const estSiege = entite.role === "siege";
          const estMere = entite.role === "mere";
          const cliquable = estSiege || estMere || entite.status === "active";
          const sousTitre = estSiege
            ? tr("Entreprise principale")
            : estMere
              ? tr("Entreprise mère · siège")
              : translateCountry(entite.pays);
          const listSep = language === "ar" ? "، " : ", ";
          const paysLiesLabel = entite.paysLies?.length
            ? entite.paysLies.map((p) => translateCountry(p)).join(listSep)
            : "";

          return (
            <button
              key={entite.id}
              type="button"
              disabled={!cliquable}
              onClick={() => ouvrirEntite(entite)}
              className={cn(
                "flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3.5 text-left transition",
                cliquable &&
                  "cursor-pointer hover:border-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary,#2563EB)]",
                !cliquable && "cursor-not-allowed opacity-75",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-2.5">
                  <span
                    className={cn(
                      "mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg",
                      estSiege
                        ? "bg-slate-800 text-white"
                        : estMere
                          ? "bg-indigo-100 text-indigo-900"
                          : "bg-sky-100 text-sky-900",
                    )}
                    aria-hidden
                  >
                    {estSiege ? (
                      <Building2 className="size-4" strokeWidth={2} />
                    ) : estMere ? (
                      <Landmark className="size-4" strokeWidth={2} />
                    ) : (
                      <MapPin className="size-4" strokeWidth={2} />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="m-0 truncate text-[13px] font-bold text-slate-900">
                      {entite.nom}
                    </p>
                    <p className="m-0 mt-0.5 text-[11px] font-medium text-slate-500">
                      {sousTitre}
                    </p>
                  </div>
                </div>
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ring-1",
                    tone.bg,
                    tone.text,
                    tone.ring,
                  )}
                >
                  <span className={cn("size-1.5 rounded-full", tone.dot)} aria-hidden />
                  {tr(tone.label)}
                </span>
              </div>

              <p className="m-0 text-[12px] font-medium text-slate-600">
                {tr(entite.santeLabel)}
              </p>

              <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5">
                {estMere ? (
                  <>
                    <div className="min-w-0">
                      <p className="m-0 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        <Globe2 className="size-3" aria-hidden />
                        {tr("Pays")}
                      </p>
                      <p className="m-0 mt-0.5 text-[13px] font-bold text-slate-800">
                        {entite.paysCouverts ?? 0}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="m-0 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        {tr("Filiales GIE")}
                      </p>
                      <p className="m-0 mt-0.5 truncate text-[13px] font-bold text-slate-800">
                        {entite.filialesGie ?? 0}
                        {paysLiesLabel ? (
                          <span className="ml-1 text-[11px] font-medium text-slate-500">
                            · {paysLiesLabel}
                          </span>
                        ) : null}
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="min-w-0">
                      <p className="m-0 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        <Users className="size-3" aria-hidden />
                        {tr("Effectif")}
                      </p>
                      <p className="m-0 mt-0.5 text-[13px] font-bold text-slate-800">
                        {entite.employesActifs}
                        {entite.enConge > 0 ? (
                          <span className="ml-1 text-[11px] font-medium text-slate-500">
                            {tr(`· ${entite.enConge} congé`)}
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="m-0 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        {tr(`CA ${entite.annee}`)}
                      </p>
                      <p className="m-0 mt-0.5 truncate text-[13px] font-bold text-slate-800">
                        {entite.chiffreAffairesLabel || "0"}
                      </p>
                    </div>
                  </>
                )}
              </div>

              {!estMere && entite.congesEnAttente > 0 ? (
                <p className="m-0 flex items-center gap-1.5 text-[12px] font-semibold text-amber-800">
                  <AlertCircle className="size-3.5 shrink-0" aria-hidden />
                  {tr(
                    `${entite.congesEnAttente} demande${entite.congesEnAttente > 1 ? "s" : ""} de congé à traiter`,
                  )}
                </p>
              ) : null}

              {estMere && entite.congesEnAttente > 0 ? (
                <p className="m-0 flex items-center gap-1.5 text-[12px] font-semibold text-amber-800">
                  <AlertCircle className="size-3.5 shrink-0" aria-hidden />
                  {tr(
                    `${entite.congesEnAttente} demande${entite.congesEnAttente > 1 ? "s" : ""} sur le périmètre`,
                  )}
                </p>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
