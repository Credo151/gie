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
  durationMs = 4500,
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
      className="pointer-events-none fixed inset-x-0 top-4 z-[2000] flex justify-center px-4"
      role="status"
      aria-live="polite"
    >
      <div
        className={cn(
          "admin-toast pointer-events-auto flex w-full max-w-md items-center gap-3 px-4 py-3",
          tone === "error" ? "admin-toast--error" : "admin-toast--ok",
        )}
      >
        <Icon className="size-5 shrink-0" aria-hidden />
        <p className="m-0 flex-1 text-[14px] font-bold leading-snug">{message}</p>
        <button
          type="button"
          className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center !rounded-md !border-0 !bg-transparent !p-0 !text-white"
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
