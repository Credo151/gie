import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import Skeleton from "./Skeleton";

/**
 * État de chargement réutilisable — spinner Lucide + option skeleton.
 */
export default function LoadingState({
  label = "Chargement…",
  variant = "spinner",
  className,
}) {
  if (variant === "quitus") {
    return (
      <div
        className={cn("mx-auto flex w-full max-w-3xl flex-col gap-4", className)}
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <span className="sr-only">{label}</span>
        <div className="flex items-center gap-3">
          <Loader2
            className="size-5 animate-spin text-[var(--brand-primary,#2563EB)]"
            aria-hidden
          />
          <p className="m-0 text-sm font-semibold text-slate-600">{label}</p>
        </div>
        <Skeleton className="h-16 w-full rounded-xl" />
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <Skeleton className="mb-3 h-3 w-28" />
          <Skeleton className="mb-4 h-10 w-full rounded-md" />
          <Skeleton className="mb-4 h-12 w-full rounded-lg" />
          <div className="flex justify-end gap-2">
            <Skeleton className="h-9 w-24 rounded-md" />
            <Skeleton className="h-9 w-28 rounded-md" />
          </div>
        </div>
      </div>
    );
  }

  if (variant === "entreprise") {
    return (
      <div
        className={cn("flex w-full flex-col gap-4", className)}
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <span className="sr-only">{label}</span>
        <div className="flex items-center gap-3">
          <Loader2
            className="size-5 animate-spin text-[var(--brand-primary,#2563EB)]"
            aria-hidden
          />
          <p className="m-0 text-sm font-semibold text-slate-600">{label}</p>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <Skeleton className="size-12 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-5 w-48 max-w-full" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
        </div>
        <Skeleton className="h-10 w-full rounded-lg" />
        <Skeleton className="h-28 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex items-center justify-center gap-3 py-10 text-slate-600",
        className,
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <Loader2
        className="size-5 animate-spin text-[var(--brand-primary,#2563EB)]"
        aria-hidden
      />
      <p className="m-0 text-sm font-semibold">{label}</p>
    </div>
  );
}
