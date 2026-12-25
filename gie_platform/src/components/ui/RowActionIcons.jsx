import React from "react";
import { cn } from "@/lib/utils";
import { TableActionIcon } from "../icons/TableActionIcons";

/**
 * Actions d'une ligne de tableau affichées à plat : uniquement des icônes côte à côte
 * (pas de menu ⋮), chacune avec une infobulle et un libellé accessible.
 *
 * @param {Array<{ key: string, label: string, icon?: React.ReactNode|string, danger?: boolean, disabled?: boolean }>} items
 * @param {(key: string) => void} onAction
 * @param {string} [className]
 */
export default function RowActionIcons({ items, onAction, className }) {
  return (
    <div className={cn("inline-flex items-center gap-0.5", className)} role="group">
      {items.map((item) => {
        const iconNode =
          typeof item.icon === "string" ? <TableActionIcon name={item.icon} /> : item.icon;
        return (
          <button
            key={item.key}
            type="button"
            title={item.label}
            aria-label={item.label}
            disabled={item.disabled}
            onClick={(e) => {
              e.stopPropagation();
              onAction(item.key);
            }}
            className={cn(
              "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md !border-0 !bg-transparent !p-0 text-[var(--Couleurs-Primaire-950,#1E3A8A)] transition-colors",
              "[&_svg]:size-[1.05rem] [&_svg]:shrink-0",
              "hover:!bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--brand-primary,#2563EB)]",
              "disabled:cursor-not-allowed disabled:opacity-40",
              item.danger && "!text-red-600 hover:!bg-red-50",
            )}
          >
            {iconNode}
          </button>
        );
      })}
    </div>
  );
}
