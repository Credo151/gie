import React from "react";
import { cn } from "@/lib/utils";

const TONS = {
  ok: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  attention: "bg-amber-50 text-amber-700 ring-amber-200",
  danger: "bg-rose-50 text-rose-700 ring-rose-200",
  info: "bg-sky-50 text-sky-700 ring-sky-200",
  groupe: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  neutre: "bg-slate-100 text-slate-500 ring-slate-200",
};
const POINTS = {
  ok: "bg-emerald-500",
  attention: "bg-amber-500",
  danger: "bg-rose-500",
  info: "bg-sky-500",
  groupe: "bg-indigo-500",
  neutre: "bg-slate-400",
};

/** Étiquette arrondie avec un point de couleur (statuts, types). */
export default function Badge({ ton = "neutre", children, className }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1",
        TONS[ton],
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", POINTS[ton])} />
      {children}
    </span>
  );
}
