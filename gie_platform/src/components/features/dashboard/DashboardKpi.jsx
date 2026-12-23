import React from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import useCountUp from "../../../hooks/useCountUp";
import { useLanguage } from "../../../i18n/LanguageContext";
import iconeBulletinsAValider from "../../../assets/dashboard/bulletins-a-valider.png";
import iconeChiffreAffaires from "../../../assets/dashboard/chiffre-affaires.png";
import iconeClients from "../../../assets/dashboard/clients.png";
import iconeConges from "../../../assets/dashboard/conges.png";
import iconeContrats from "../../../assets/dashboard/contrats.png";
import iconeEmployes from "../../../assets/dashboard/employes.png";
import iconeEntreprises from "../../../assets/dashboard/entreprises.png";
import iconeMasseSalariale from "../../../assets/dashboard/masse-salariale.png";
import iconeProjets from "../../../assets/dashboard/projets.png";

/**
 * Classes écrites en entier pour que Tailwind les détecte.
 * `image` : icône fournie, rendue en blanc sur la pastille colorée.
 * `Icone` : icône Lucide blanche sur pastille colorée.
 */
const TONES = {
  ca: {
    image: iconeChiffreAffaires,
    pastille: "bg-linear-to-br from-[#6b97ad] to-[#3f6377] shadow-[#557C91]/40",
    halo: "bg-[#557C91]",
    barre: "bg-linear-to-r from-[#6b97ad] to-[#3f6377]",
  },
  clients: {
    image: iconeClients,
    pastille: "bg-linear-to-br from-teal-400 to-cyan-600 shadow-teal-500/40",
    halo: "bg-teal-500",
    barre: "bg-linear-to-r from-teal-400 to-cyan-600",
  },
  employees: {
    image: iconeEmployes,
    pastille: "bg-linear-to-br from-sky-400 to-indigo-500 shadow-sky-500/40",
    halo: "bg-sky-500",
    barre: "bg-linear-to-r from-sky-400 to-indigo-500",
  },
  conges: {
    image: iconeConges,
    pastille: "bg-linear-to-br from-amber-400 to-orange-500 shadow-amber-500/40",
    halo: "bg-amber-500",
    barre: "bg-linear-to-r from-amber-400 to-orange-500",
  },
  paie: {
    image: iconeBulletinsAValider,
    pastille: "bg-linear-to-br from-emerald-400 to-emerald-600 shadow-emerald-500/40",
    halo: "bg-emerald-500",
    barre: "bg-linear-to-r from-emerald-400 to-emerald-600",
  },
  masse: {
    image: iconeMasseSalariale,
    pastille: "bg-linear-to-br from-[#6b97ad] to-[#3f6377] shadow-[#557C91]/40",
    halo: "bg-[#557C91]",
    barre: "bg-linear-to-r from-[#6b97ad] to-[#3f6377]",
  },
  contrats: {
    image: iconeContrats,
    pastille: "bg-linear-to-br from-rose-400 to-rose-600 shadow-rose-500/40",
    halo: "bg-rose-500",
    barre: "bg-linear-to-r from-rose-400 to-rose-600",
  },
  projets: {
    image: iconeProjets,
    pastille: "bg-linear-to-br from-violet-400 to-violet-600 shadow-violet-500/40",
    halo: "bg-violet-500",
    barre: "bg-linear-to-r from-violet-400 to-violet-600",
  },
  filiales: {
    image: iconeEntreprises,
    pastille: "bg-linear-to-br from-slate-500 to-slate-700 shadow-slate-500/40",
    halo: "bg-slate-500",
    barre: "bg-linear-to-r from-slate-500 to-slate-700",
  },
  meres: {
    image: iconeEntreprises,
    pastille: "bg-linear-to-br from-slate-500 to-slate-700 shadow-slate-500/40",
    halo: "bg-slate-500",
    barre: "bg-linear-to-r from-slate-500 to-slate-700",
  },
};

/** Style d'une carte : son `id` (ca, clients, employees, conges, paie, masse, contrats, projets…). */
function cleDeStat(stat) {
  return TONES[stat.id] ? stat.id : "ca";
}
/** « 34 650 000 FCFA » → nombre, unité et cible numérique (NaN si décimal ou non numérique). */
function decouper(valeur) {
  const brut = String(valeur ?? "").trim();
  const m = brut.match(/^(-?[\d\s\u00a0\u202f]+(?:[.,]\d+)?)(?:\s*(\D.*))?$/);
  if (!m) return { nombre: brut, unite: "", cible: NaN };
  const nombre = m[1].trim();
  const decimal = /[.,]/.test(nombre);
  const cible = decimal ? NaN : Number(nombre.replace(/[\s\u00a0\u202f]/g, ""));
  return {
    nombre,
    unite: (m[2] || "").trim(),
    cible: Number.isFinite(cible) ? cible : NaN,
  };
}

/**
 * Indicateur du tableau de bord entreprise : icône colorée, chiffre qui défile,
 * unité en petit et explication sur une ligne. Cliquable si `onClick` est fourni.
 */
export default function DashboardKpi({ stat, index = 0, onClick }) {
  const { tr, locale } = useLanguage();
  const tone = TONES[cleDeStat(stat)];
  const { Icone, image } = tone;
  const { nombre, unite, cible } = decouper(stat.value);
  const anime = useCountUp(cible);
  const nombreAffiche = Number.isFinite(cible)
    ? Math.round(anime).toLocaleString(locale)
    : nombre;

  // Un <div role="button"> et non un <button> : le CSS global des boutons (fond gris,
  // marges) l'emporterait sur les classes Tailwind.
  const interactif = onClick
    ? {
        role: "button",
        tabIndex: 0,
        onClick,
        onKeyDown: (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClick();
          }
        },
      }
    : {};

  return (
    <div
      {...interactif}
      className={cn(
        "admin-rise group relative flex min-w-0 flex-col gap-2.5 overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-4 text-left shadow-[0_1px_2px_rgba(16,24,40,0.05),0_10px_24px_-12px_rgba(16,24,40,0.14)] transition-all duration-300 ease-out",
        onClick
          ? "cursor-pointer hover:-translate-y-1 hover:shadow-[0_2px_4px_rgba(16,24,40,0.06),0_20px_36px_-14px_rgba(16,24,40,0.24)] focus-visible:border-[#557C91]"
          : "hover:shadow-[0_2px_4px_rgba(16,24,40,0.06),0_14px_28px_-14px_rgba(16,24,40,0.2)]",
      )}
      style={{ "--rise-delay": `${index * 70}ms` }}
    >
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute -right-10 -top-10 size-28 rounded-full opacity-[0.10] blur-2xl transition-opacity duration-500 group-hover:opacity-25",
          tone.halo,
        )}
      />

      <div className="relative flex items-center gap-2.5">
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-xl text-white shadow-lg transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110",
            tone.pastille,
          )}
        >
          {image ? (
            <img
              src={image}
              alt=""
              aria-hidden
              draggable={false}
              className="size-5 object-contain brightness-0 invert"
            />
          ) : (
            <Icone size={18} aria-hidden />
          )}
        </span>
        <h3 className="m-0 min-w-0 flex-1 truncate text-[12px] font-semibold text-slate-600">
          {tr(stat.title)}
        </h3>
        {onClick ? (
          <ChevronRight
            size={16}
            aria-hidden
            className="shrink-0 text-slate-300 transition-all duration-300 group-hover:translate-x-0.5 group-hover:text-slate-500"
          />
        ) : null}
      </div>

      <div className="relative flex flex-wrap items-baseline gap-x-1.5">
        <span className="text-[20px] font-extrabold leading-tight tabular-nums text-[var(--Couleurs-Primaire-950,#263746)]">
          {nombreAffiche}
        </span>
        {unite ? (
          <span className="text-[11px] font-semibold text-slate-500">{unite}</span>
        ) : null}
      </div>

      <p className="relative m-0 text-[11px] leading-snug text-slate-500">
        {tr(stat.subtitle)}
      </p>

      <span
        aria-hidden
        className={cn(
          "absolute inset-x-0 bottom-0 h-[3px] origin-left scale-x-0 transition-transform duration-500 ease-out group-hover:scale-x-100",
          tone.barre,
        )}
      />
    </div>
  );
}

/** Carte grise pendant le chargement. */
export function DashboardKpiSquelette() {
  return (
    <div
      aria-hidden
      className="flex animate-pulse flex-col gap-2.5 rounded-2xl border border-slate-200/70 bg-white p-4"
    >
      <div className="flex items-center gap-2.5">
        <span className="size-9 rounded-xl bg-slate-100" />
        <span className="h-3 w-28 rounded bg-slate-100" />
      </div>
      <span className="h-5 w-32 rounded bg-slate-100" />
      <span className="h-3 w-40 rounded bg-slate-100" />
    </div>
  );
}
