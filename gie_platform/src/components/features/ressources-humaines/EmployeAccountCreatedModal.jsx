import React, { useState } from "react";
import { CheckCircle2, Copy, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import SurfaceModal from "../../ui/SurfaceModal";

function CopyField({ label, value }) {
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
    <div className="text-left">
      <span className="mb-1 block text-[11px] font-bold tracking-wide text-slate-500 uppercase">
        {label}
      </span>
      <div className="flex items-stretch gap-2">
        <code className="box-border min-w-0 flex-1 overflow-x-auto rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-sm text-slate-900">
          {value || "—"}
        </code>
        <button
          type="button"
          onClick={handleCopy}
          className={cn(
            "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-xs font-bold transition-colors",
            copied
              ? "border-emerald-300 bg-emerald-50 text-emerald-800"
              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
          )}
        >
          {copied ? (
            <>
              <Check className="size-3.5" aria-hidden />
              Copié
            </>
          ) : (
            <>
              <Copy className="size-3.5" aria-hidden />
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
}) {
  const [copiedAll, setCopiedAll] = useState(false);

  if (!account) return null;

  const mailOk = Boolean(account.emailSent);
  const mailDev = Boolean(account.emailSimulated || account.simulated);
  const mailStatus = mailOk
    ? "Un email contenant les identifiants a été envoyé."
    : mailDev
      ? "Mode développement : l'email n'a pas été envoyé (SMTP non configuré). Communiquez les identifiants manuellement."
      : account.emailError
        ? `L'email n'a pas pu être envoyé (${account.emailError}). Communiquez les identifiants manuellement.`
        : "Communiquez ces identifiants à l'utilisateur.";

  const handleCopyAll = async () => {
    const lines = [
      account.email ? `Email : ${account.email}` : null,
      account.username ? `Identifiant : ${account.username}` : null,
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
      className="!flex !h-auto !max-h-[calc(100dvh-1rem)] !w-[min(760px,calc(100vw-1rem))] !max-w-[760px] !flex-col !overflow-hidden !p-0 !text-left"
      ariaLabel="Compte créé"
    >
      <div className="shrink-0 border-b border-slate-200 px-6 py-4 text-center">
        <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <CheckCircle2 className="size-6" aria-hidden />
        </div>
        <h3 className="m-0 text-lg font-bold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
          {title}
        </h3>
        {employeName ? (
          <p className="m-0 mt-1 text-sm leading-snug text-slate-600">
            {introPrefix} <strong className="text-slate-900">{employeName}</strong> est prêt.
          </p>
        ) : null}
        {account.roleLabel ? (
          <p className="m-0 mt-1 text-xs text-slate-500">
            Rôle : <strong className="text-slate-800">{account.roleLabel}</strong>
          </p>
        ) : null}
      </div>

      <div className="min-h-0 space-y-3 overflow-y-auto px-6 py-4">
        {account.temporaryPassword ? (
          <p className="m-0 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-amber-950">
            Conservez ces identifiants : le mot de passe ne sera plus affiché après fermeture.
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <CopyField label="Email" value={account.email} />
          <CopyField label="Identifiant" value={account.username} />
          {account.temporaryPassword ? (
            <div className="sm:col-span-2">
              <CopyField
                label="Mot de passe temporaire"
                value={account.temporaryPassword}
              />
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={handleCopyAll}
          className={cn(
            "inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3 py-2.5 text-sm font-bold transition-colors",
            copiedAll
              ? "border-emerald-300 bg-emerald-50 text-emerald-800"
              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
          )}
        >
          {copiedAll ? (
            <>
              <Check className="size-4" aria-hidden />
              Tout copié
            </>
          ) : (
            <>
              <Copy className="size-4" aria-hidden />
              Tout copier
            </>
          )}
        </button>

        <p
          className={cn(
            "m-0 rounded-lg border px-3.5 py-2.5 text-xs font-medium leading-relaxed",
            mailOk
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-amber-200 bg-amber-50 text-amber-950",
          )}
        >
          {mailStatus}
        </p>
      </div>

      <div className="shrink-0 border-t border-slate-200 px-6 py-3">
        <button
          type="button"
          className="!flex !w-full !cursor-pointer !items-center !justify-center !rounded-md !border-0 !bg-[var(--brand-primary,#2563EB)] !px-4 !py-3 !text-sm !font-bold !text-white hover:!bg-[var(--Couleurs-Primaire-900,#1E40AF)]"
          onClick={onClose}
        >
          Fermer
        </button>
      </div>
    </SurfaceModal>
  );
}
