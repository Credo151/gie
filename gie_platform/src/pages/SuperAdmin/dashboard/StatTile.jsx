import React from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import useCountUp from "../../../hooks/useCountUp";
import { formatPercent } from "./formatters";

const STAT_TONES = {
  marque: "bg-linear-to-br from-[#6b97ad] to-[#3f6377] shadow-[#557C91]/40",
  vert: "bg-linear-to-br from-emerald-400 to-emerald-600 shadow-emerald-500/40",
  bleu: "bg-linear-to-br from-sky-400 to-indigo-500 shadow-sky-500/40",
  orange: "bg-linear-to-br from-amber-400 to-orange-500 shadow-amber-500/40",
  rouge: "bg-linear-to-br from-rose-400 to-rose-600 shadow-rose-500/40",
};

function getVariationTheme(variation, inverse) {
  const positive = variation >= 0;
  const favorable = inverse ? !positive : positive;

  return favorable
    ? {
        className: "border-emerald-200 bg-emerald-50 text-emerald-700",
        Icon: positive ? ArrowUpRight : ArrowDownRight,
      }
    : {
        className: "border-rose-200 bg-rose-50 text-rose-700",
        Icon: positive ? ArrowUpRight : ArrowDownRight,
      };
}

export default function StatTile({
  Icone,
  ton = "marque",
  valeur,
  label,
  aide,
  variation,
  variationLabel,
  inverse = false,
  onOpen,
  actif = false,
  delay = 0,
  className,
}) {
  const isNumber = typeof valeur === "number" && Number.isFinite(valeur);
  const animatedValue = useCountUp(isNumber ? valeur : NaN, 800);
  const Root = onOpen ? "button" : "div";
  const hasVariation = Number.isFinite(variation);
  const variationTheme = hasVariation ? getVariationTheme(variation, inverse) : null;

  return (
    <Root
      {...(onOpen
        ? { type: "button", onClick: onOpen, "aria-pressed": actif }
        : {})}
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
          "grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white shadow-lg transition-transform duration-300",
          onOpen && "group-hover:-rotate-6 group-hover:scale-110",
          STAT_TONES[ton],
        )}
      >
        {Icone ? React.createElement(Icone, { size: 18, "aria-hidden": true }) : null}
      </span>

      <span className="min-w-0 flex-1">
        <span className="block text-[22px] font-extrabold leading-none tabular-nums text-black">
          {isNumber ? Math.round(animatedValue) : "-"}
        </span>
        <span className="mt-1 block text-[14px] font-bold leading-tight text-black">
          {label}
        </span>

        {aide ? (
          <span className="mt-0.5 block text-[13px] font-medium leading-snug text-black">
            {aide}
          </span>
        ) : null}

        {hasVariation && variationTheme ? (
          <span className="mt-2 flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                variationTheme.className,
              )}
            >
              {React.createElement(variationTheme.Icon, {
                size: 12,
                "aria-hidden": true,
              })}
              {formatPercent(variation, { signed: true })}
            </span>
            {variationLabel ? (
              <span className="text-[12px] font-medium text-slate-500">
                {variationLabel}
              </span>
            ) : null}
          </span>
        ) : null}
      </span>

      {onOpen ? (
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-[3px] origin-left scale-x-0 bg-linear-to-r from-[#6b97ad] to-[#3f6377] transition-transform duration-500 group-hover:scale-x-100"
        />
      ) : null}
    </Root>
  );
}
