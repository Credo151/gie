import React from "react";
import { X } from "lucide-react";
import SurfaceModal from "../../ui/SurfaceModal";

/** Identifiants à transmettre à la main quand l'e-mail d'accès n'a pas pu partir. */
export default function ManualAccessModal({ access, onClose }) {
  return (
    <SurfaceModal
      open={Boolean(access)}
      onClose={onClose}
      className="!w-[min(440px,calc(100vw-1.5rem))] !max-w-[440px] !p-0 !text-left"
      ariaLabel="Identifiants à transmettre"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <h3 className="m-0 text-base font-bold text-[var(--Couleurs-Primaire-950,#263746)]">
          E-mail non envoyé
        </h3>
        <button
          type="button"
          className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
          onClick={onClose}
          aria-label="Fermer"
        >
          <X size={16} aria-hidden />
        </button>
      </div>
      <div className="space-y-3 px-4 py-3 text-[13px] text-slate-600">
        <p className="m-0">
          {access?.emailError
            ? `L'envoi a échoué (${access.emailError}).`
            : "L'envoi d'e-mails n'est pas configuré sur ce serveur."}{" "}
          Transmettez ces identifiants à l&apos;utilisateur par un canal sûr ; il devra choisir un
          nouveau mot de passe à la connexion.
        </p>
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 rounded-lg bg-slate-50 px-3 py-2.5">
          <dt className="font-semibold text-slate-500">E-mail</dt>
          <dd className="m-0 break-all font-semibold text-slate-800">{access?.email}</dd>
          <dt className="font-semibold text-slate-500">Mot de passe</dt>
          <dd className="m-0 font-mono font-semibold text-slate-800" data-no-translate>
            {access?.temporaryPassword}
          </dd>
        </dl>
      </div>
      <div className="flex justify-end border-t border-slate-200 px-4 py-3">
        <button
          type="button"
          className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-[#3f6377] bg-[#3f6377] px-3 text-xs font-semibold text-white"
          onClick={onClose}
        >
          Fermer
        </button>
      </div>
    </SurfaceModal>
  );
}
