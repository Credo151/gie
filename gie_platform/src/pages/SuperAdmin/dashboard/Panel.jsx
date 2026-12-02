import React from "react";
import { cn } from "@/lib/utils";

/** Bloc blanc du tableau de bord : titre compact + action facultative. */
export default function Panel({ title, action, children, className, bodyClassName, delay = 0 }) {
  return (
    <section
      className={cn(
        "admin-rise flex min-w-0 flex-col rounded-2xl border border-slate-200/70 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.05),0_10px_24px_-12px_rgba(16,24,40,0.12)]",
        className,
      )}
      style={{ "--rise-delay": `${delay}ms` }}
    >
      <header className="flex items-center justify-between gap-3 px-4 pb-2 pt-3.5">
        <h2 className="m-0 text-[13px] font-bold tracking-tight text-[var(--Couleurs-Primaire-950,#263746)]">
          {title}
        </h2>
        {action}
      </header>
      <div className={cn("min-h-0 flex-1 px-4 pb-4", bodyClassName)}>
        {children}
      </div>
    </section>
  );
}
