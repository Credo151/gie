import React from "react";
import {
  CheckCircle2,
  FileCheck2,
  Landmark,
  Receipt,
  ShoppingCart,
  Users,
  Wallet,
} from "lucide-react";
import Panel from "./Panel";

/** Une icône parlante selon le type d'événement (déduit du libellé). */
function iconePour(libelle = "") {
  const t = libelle.toLowerCase();
  if (t.includes("paie")) return Wallet;
  if (t.includes("facture")) return Receipt;
  if (t.includes("commande")) return ShoppingCart;
  if (t.includes("bancaire")) return Landmark;
  if (t.includes("employé")) return Users;
  if (t.includes("export") || t.includes("fec")) return FileCheck2;
  return CheckCircle2;
}

/** Fil chronologique des dernières opérations de la filiale. */
export default function ActiviteRecente({ activite, delay = 0, className }) {
  return (
    <Panel
      title="Activité récente"
      delay={delay}
      className={className}
      action={
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
          </span>
          En direct
        </span>
      }
    >
      <ul className="m-0 list-none p-0">
        {activite.map((a, i) => {
          const Icone = iconePour(a.libelle);
          return (
            <li
              key={a.id}
              className="group relative flex items-start gap-3 rounded-xl px-1.5 py-1.5 transition-colors duration-200 hover:bg-slate-50"
            >
              {i < activite.length - 1 ? (
                <span
                  aria-hidden
                  className="absolute left-[19px] top-9 h-[calc(100%-1.5rem)] w-px bg-slate-200"
                />
              ) : null}
              <span className="relative grid size-7 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-4 ring-white transition-transform duration-300 group-hover:scale-110 group-hover:bg-emerald-100">
                <Icone size={14} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <strong className="block text-[12px] leading-snug text-slate-800">
                  {a.libelle}
                </strong>
                <span className="block text-[11px] text-slate-500">
                  {a.lieu}
                  <span aria-hidden className="mx-1.5 text-slate-300">
                    •
                  </span>
                  {a.quand}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
