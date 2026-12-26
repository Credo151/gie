import React, { useState } from "react";
import { CheckCircle2, MailWarning } from "lucide-react";
import { cn } from "@/lib/utils";
import SurfaceModal from "../../ui/SurfaceModal";

/**
 * Accusé affiché après création d'un compte : à qui les accès ont été envoyés, jamais les
 * identifiants. `onResend` (facultatif) renvoie l'e-mail et retourne `{ emailSent, emailSimulated }`.
 */
export default function EmployeAccountCreatedModal({
  open,
  onClose,
  account,
  employeName,
  title = "Employé et compte créés",
  introPrefix = "Le compte portail de",
  warning = "",
  info = "",
  onResend,
}) {
  const [renvoi, setRenvoi] = useState(null);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);

  if (!account) return null;

  // Un renvoi ne concerne que le compte affiché au moment du clic.
  const renvoiActuel = renvoi?.account === account ? renvoi : null;
  const envoi = renvoiActuel?.result || account;
  const envoye = Boolean(envoi.emailSent);
  const sansMessagerie = !envoye && Boolean(envoi.emailSimulated || envoi.simulated);
  const adresse = <strong className="break-all">{account.email}</strong>;

  const handleResend = async () => {
    setEnvoiEnCours(true);
    try {
      setRenvoi({ account, result: (await onResend()) || {} });
    } catch (err) {
      setRenvoi({
        account,
        result: {},
        erreur: err.message || "Le renvoi a échoué.",
      });
    } finally {
      setEnvoiEnCours(false);
    }
  };

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className="!flex !h-auto !max-h-[min(100dvh-1rem,640px)] !w-[min(480px,calc(100vw-1rem))] !max-w-[480px] !flex-col !overflow-hidden !p-0 !text-left"
      ariaLabel="Compte créé"
    >
      <div className="shrink-0 border-b border-slate-200 px-4 py-3">
        <div className="flex items-start gap-2.5">
          <div
            className={cn(
              "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full",
              envoye ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700",
            )}
          >
            {envoye ? (
              <CheckCircle2 className="size-4" aria-hidden />
            ) : (
              <MailWarning className="size-4" aria-hidden />
            )}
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

      <div className="min-h-0 space-y-2 overflow-y-auto px-4 py-3">
        <p
          role="status"
          className={cn(
            "m-0 rounded-md border px-3 py-2.5 text-[13px] font-medium leading-snug",
            envoye
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-amber-200 bg-amber-50 text-amber-950",
          )}
        >
          {envoye ? (
            <>Les accès ont été envoyés par e-mail à {adresse}.</>
          ) : sansMessagerie ? (
            <>
              L&apos;envoi d&apos;e-mails n&apos;est pas configuré sur ce serveur : rien n&apos;a
              été envoyé à {adresse}.
            </>
          ) : (
            <>
              Le compte est créé, mais l&apos;e-mail d&apos;accès n&apos;a pas pu partir vers{" "}
              {adresse}.{" "}
              {onResend
                ? "Réessayez maintenant ou plus tard."
                : "La personne pourra recevoir un lien avec « Mot de passe oublié » sur la page de connexion."}
            </>
          )}
        </p>
        {renvoiActuel?.erreur ? (
          <p role="alert" className="m-0 text-[12px] font-medium leading-snug text-red-700">
            {renvoiActuel.erreur}
          </p>
        ) : null}
        {warning ? (
          <p className="m-0 rounded-md border border-orange-300 bg-orange-50 px-3 py-2 text-[12px] font-semibold leading-snug text-orange-950">
            {warning}
          </p>
        ) : null}
        {info ? (
          <p className="m-0 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12px] font-medium leading-snug text-emerald-900">
            {info}
          </p>
        ) : null}
      </div>

      <div className="flex shrink-0 gap-2 border-t border-slate-200 px-4 py-2.5">
        {!envoye && !sansMessagerie && onResend ? (
          <button
            type="button"
            onClick={handleResend}
            disabled={envoiEnCours}
            className="inline-flex flex-1 cursor-pointer items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-2 text-[13px] font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
          >
            {envoiEnCours ? "Envoi…" : "Renvoyer les accès"}
          </button>
        ) : null}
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
