import React from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Clock, Info } from "lucide-react";
import { cn } from "@/lib/utils";

const NIVEAUX = {
  danger: {
    Icone: AlertTriangle,
    pastille: "bg-linear-to-br from-rose-400 to-rose-600",
  },
  warning: {
    Icone: Clock,
    pastille: "bg-linear-to-br from-amber-400 to-orange-500",
  },
  info: {
    Icone: Info,
    pastille: "bg-linear-to-br from-sky-400 to-indigo-500",
  },
};

export default function FinanceAlerteList({ alertes = [] }) {
  const navigate = useNavigate();
  if (!alertes.length) {
    return (
      <p className="m-0 px-4 py-6 text-center text-[13px] text-slate-500">
        Rien à traiter pour le moment.
      </p>
    );
  }

  return (
    <ul className="m-0 list-none divide-y divide-slate-100 p-0">
      {alertes.map((a) => {
        const tone = NIVEAUX[a.niveau] || NIVEAUX.info;
        const { Icone } = tone;
        const cliquable = Boolean(a.to);
        return (
          <li key={a.id}>
            <button
              type="button"
              disabled={!cliquable}
              onClick={() => cliquable && navigate(a.to)}
              className={cn(
                "flex w-full items-start gap-3 px-4 py-3 text-left transition",
                cliquable && "cursor-pointer hover:bg-slate-50",
                !cliquable && "cursor-default",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg text-white",
                  tone.pastille,
                )}
              >
                <Icone className="size-4" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-bold text-slate-800">
                  {a.titre}
                </span>
                <span className="mt-0.5 block text-[12px] text-slate-500">
                  {a.detail}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
