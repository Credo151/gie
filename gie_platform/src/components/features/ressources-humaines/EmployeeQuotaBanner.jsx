import React, { useState } from "react";
import { cn } from "@/lib/utils";
import authService from "../../../services/authService";
import { requestQuotaUpgrade } from "../../../services/employesService";

const TONES = {
  near: {
    box: "border-sky-200 bg-sky-50 text-sky-950",
    bar: "bg-sky-500",
    title: "Vous approchez de votre plafond d'employés",
  },
  reached: {
    box: "border-amber-200 bg-amber-50 text-amber-950",
    bar: "bg-amber-500",
    title: "Quota d'employés atteint",
  },
  tolerance: {
    box: "border-orange-300 bg-orange-50 text-orange-950",
    bar: "bg-orange-500",
    title: "Quota d'employés dépassé",
  },
  blocked: {
    box: "border-rose-200 bg-rose-50 text-rose-950",
    bar: "bg-rose-500",
    title: "Ajouts d'employés bloqués",
  },
};

const REQUEST_ROLES = ["company_admin", "admin", "rh_manager"];

/**
 * Alerte quota d'employés : visible dès 80 % du quota, avec demande de changement d'offre.
 * @param {{ usage: object|null, className?: string }} props usage = GET /rh/employes/quota
 */
export default function EmployeeQuotaBanner({ usage, className }) {
  const [state, setState] = useState("idle");
  const [error, setError] = useState("");

  const tone = TONES[usage?.alertLevel];
  if (!tone) return null;

  const canRequest = REQUEST_ROLES.includes(authService.getUser()?.role);
  const pct = usage.quota ? Math.min(100, Math.round((usage.current / usage.quota) * 100)) : 0;

  const handleRequest = async () => {
    setState("sending");
    setError("");
    try {
      const result = await requestQuotaUpgrade();
      setState(result.alreadyRequested ? "already" : "sent");
    } catch (err) {
      setError(err.message || "Demande impossible.");
      setState("idle");
    }
  };

  return (
    <div
      role="status"
      className={cn("rounded-lg border px-3 py-2.5 text-[13px]", tone.box, className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <strong className="block text-[13px]">{tone.title}</strong>
          <p className="m-0 mt-0.5 leading-snug">{usage.alertMessage}</p>
        </div>
        {canRequest ? (
          <button
            type="button"
            disabled={state === "sending" || state === "sent" || state === "already"}
            onClick={handleRequest}
            className="inline-flex h-8 shrink-0 cursor-pointer items-center rounded-md !border-0 !bg-[#557C91] px-3 text-xs font-semibold !text-white shadow-sm hover:!bg-[#446578] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {state === "sending"
              ? "Envoi…"
              : state === "sent" || state === "already"
                ? "Demande envoyée"
                : "Demander un changement d'offre"}
          </button>
        ) : null}
      </div>

      <div className="mt-2 flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/10">
          <div className={cn("h-full rounded-full", tone.bar)} style={{ width: `${pct}%` }} />
        </div>
        <span className="shrink-0 text-[11px] font-semibold">
          {usage.current} / {usage.quota}
          {usage.hardLimit > usage.quota ? ` (plafond ${usage.hardLimit})` : ""}
        </span>
      </div>

      {state === "sent" ? (
        <p className="m-0 mt-1.5 text-[12px] font-medium">
          L'équipe GIE a été prévenue et reviendra vers vous.
        </p>
      ) : null}
      {state === "already" ? (
        <p className="m-0 mt-1.5 text-[12px] font-medium">
          Une demande a déjà été envoyée aujourd'hui : l'équipe GIE reviendra vers vous.
        </p>
      ) : null}
      {error ? <p className="m-0 mt-1.5 text-[12px] font-semibold text-rose-700">{error}</p> : null}
    </div>
  );
}
