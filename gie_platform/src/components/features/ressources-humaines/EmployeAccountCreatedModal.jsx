import React, { useState } from "react";
import { CheckCircle2, Copy, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import SurfaceModal from "../../ui/SurfaceModal";

function CopyField({ label, value, emphasize = false }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(String(value));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.alert("Impossible de copier dans le presse-papiers.");
    }
  };

  return (
    <div className="min-w-0 text-left">
      <span
        className={cn(
          "mb-0.5 block text-[10px] font-bold tracking-wide uppercase",
          emphasize ? "text-amber-800" : "text-slate-500",
        )}
      >
        {label}
      </span>
      <div className="flex items-stretch gap-1.5">
        <code
          className={cn(
            "box-border min-w-0 flex-1 break-all rounded-md border px-2.5 py-1.5 font-mono text-[13px] leading-snug text-slate-900",
            emphasize
              ? "border-amber-300 bg-amber-50 font-semibold tracking-wide"
              : "border-slate-200 bg-slate-50",
          )}
        >
          {value || "—"}
        </code>
        <button
          type="button"
          onClick={handleCopy}
          className={cn(
            "inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2.5 text-[11px] font-bold transition-colors",
            copied
              ? "border-emerald-300 bg-emerald-50 text-emerald-800"
              : emphasize
                ? "border-amber-300 bg-white text-amber-900 hover:bg-amber-50"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
          )}
        >
          {copied ? (
            <>
              <Check className="size-3" aria-hidden />
              Copié
            </>
          ) : (
            <>
              <Copy className="size-3" aria-hidden />
              Copier
            </>
          )}
        </button>
      </div>
    </div>
  );
}

/** Modale affichée après création d'un compte (employé ou staff GIE). */
export default function EmployeAccountCreatedModal({
  open,
  onClose,
  account,
  employeName,
  title = "Employé et compte créés",
  introPrefix = "Le compte portail de",
  warning = "",
  info = "",
}) {
  const [copiedAll, setCopiedAll] = useState(false);

  if (!account) return null;

  const mailOk = Boolean(account.emailSent);
  const mailDev = Boolean(account.emailSimulated || account.simulated);
  const credentialsScheduled = Boolean(account.credentialsEmailScheduled);
  const delayMin = Math.max(
    1,
    Math.round(Number(account.credentialsEmailDelayMs || 120000) / 60000),
  );
  const mailStatus = credentialsScheduled
    ? mailOk || mailDev
      ? `Accusé de réception envoyé. Les accès suivront par e-mail dans environ ${delayMin} min.`
      : account.emailError
        ? `Accusé non envoyé (${account.emailError}). Les accès sont quand même planifiés ; communiquez aussi les identifiants manuellement.`
        : `Accusé planifié. Les accès suivront par e-mail dans environ ${delayMin} min.`
    : mailOk
      ? "E-mail envoyé avec les identifiants."
      : mailDev
        ? "SMTP non configuré : communiquez les identifiants manuellement."
        : account.emailError
          ? `E-mail non envoyé (${account.emailError}). Communiquez les identifiants manuellement.`
          : "Communiquez ces identifiants à l'utilisateur.";

  const handleCopyAll = async () => {
    const lines = [
      account.email ? `Email : ${account.email}` : null,
      account.temporaryPassword
        ? `Mot de passe temporaire : ${account.temporaryPassword}`
        : null,
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedAll(true);
      window.setTimeout(() => setCopiedAll(false), 2000);
    } catch {
      window.alert("Impossible de copier dans le presse-papiers.");
    }
  };

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className="!flex !h-auto !max-h-[min(100dvh-1rem,640px)] !w-[min(560px,calc(100vw-1rem))] !max-w-[560px] !flex-col !overflow-hidden !p-0 !text-left"
      ariaLabel="Compte créé"
    >
      <div className="shrink-0 border-b border-slate-200 px-4 py-2.5">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="size-4" aria-hidden />
          </div>
          <div className="min-w-0">
            <h3 className="m-0 text-[15px] font-bold leading-tight text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
              {title}
            </h3>
            {employeName ? (
              <p className="m-0 mt-0.5 text-[12px] leading-snug text-slate-600">
                {introPrefix}{" "}
                <strong className="text-slate-900">{employeName}</strong> est prêt.
              </p>
            ) : null}
            {account.roleLabel ? (
              <p className="m-0 mt-0.5 text-[11px] text-slate-500">
                Rôle : <strong className="text-slate-800">{account.roleLabel}</strong>
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <div className="min-h-0 space-y-2 overflow-y-auto px-4 py-2.5">
        {warning ? (
          <p className="m-0 rounded-md border border-orange-300 bg-orange-50 px-2.5 py-1.5 text-[11px] font-semibold leading-snug text-orange-950">
            {warning}
          </p>
        ) : null}
        {info ? (
          <p className="m-0 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium leading-snug text-emerald-900">
            {info}
          </p>
        ) : null}
        {account.temporaryPassword ? (
          <p className="m-0 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium leading-snug text-amber-950">
            À communiquer maintenant. Le mot de passe disparaît à la fermeture.
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-2">
          <CopyField label="E-mail" value={account.email} />
          {account.temporaryPassword ? (
            <CopyField
              label="Mot de passe temporaire"
              value={account.temporaryPassword}
              emphasize
            />
          ) : null}
        </div>

        <p
          className={cn(
            "m-0 rounded-md border px-2.5 py-1.5 text-[11px] font-medium leading-snug",
            mailOk
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-amber-200 bg-amber-50 text-amber-950",
          )}
        >
          {mailStatus}
        </p>
      </div>

      <div className="flex shrink-0 gap-2 border-t border-slate-200 px-4 py-2.5">
        <button
          type="button"
          onClick={handleCopyAll}
          className={cn(
            "inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-[13px] font-bold transition-colors",
            copiedAll
              ? "border-emerald-300 bg-emerald-50 text-emerald-800"
              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
          )}
        >
          {copiedAll ? (
            <>
              <Check className="size-3.5" aria-hidden />
              Tout copié
            </>
          ) : (
            <>
              <Copy className="size-3.5" aria-hidden />
              Tout copier
            </>
          )}
        </button>
        <button
          type="button"
          className="!flex !flex-1 !cursor-pointer !items-center !justify-center !rounded-md !border-0 !bg-[var(--brand-primary,#2563EB)] !px-3 !py-2 !text-[13px] !font-bold !text-white hover:!bg-[var(--Couleurs-Primaire-900,#1E40AF)]"
          onClick={onClose}
        >
          Fermer
        </button>
      </div>
    </SurfaceModal>
  );
}
