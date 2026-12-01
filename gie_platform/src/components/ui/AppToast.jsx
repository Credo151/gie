import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, CircleAlert, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Toast flottant (succès / erreur) — disparaît automatiquement.
 */
export default function AppToast({
  open,
  message,
  tone = "success",
  durationMs = 3200,
  onClose,
}) {
  useEffect(() => {
    if (!open || !message) return undefined;
    const timer = window.setTimeout(() => onClose?.(), durationMs);
    return () => window.clearTimeout(timer);
  }, [open, message, durationMs, onClose]);

  if (!open || !message) return null;

  const Icon = tone === "error" ? CircleAlert : CheckCircle2;

  return createPortal(
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[300] flex justify-center p-4 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:justify-end"
      role="status"
      aria-live="polite"
    >
      <div
        className={cn(
          "pointer-events-auto flex max-w-md items-start gap-3 rounded-xl border px-4 py-3 shadow-lg",
          tone === "error"
            ? "border-red-200 bg-white text-red-800"
            : "border-emerald-200 bg-white text-emerald-900",
        )}
      >
        <Icon
          className={cn(
            "mt-0.5 size-5 shrink-0",
            tone === "error" ? "text-red-600" : "text-emerald-600",
          )}
          aria-hidden
        />
        <p className="m-0 flex-1 text-sm font-semibold leading-snug">{message}</p>
        <button
          type="button"
          className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          onClick={onClose}
          aria-label="Fermer"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </div>,
    document.body,
  );
}
