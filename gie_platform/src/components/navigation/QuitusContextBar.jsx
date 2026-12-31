import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import authService from "../../services/authService";
import { isCompanyAdmin } from "../../utils/authRedirect";
import {
  fetchLienQuitus,
  getLienQuitus,
  QUITUS_LIEN_EVENT,
} from "../../services/quitusLinkService";
import { countryDisplayLabel } from "../../utils/countryFlag";

function Puce({ label, value, tone = "default", className, labelClassName }) {
  if (!value) return null;
  return (
    <span
      className={cn(
        "inline-flex h-8 max-w-full items-center gap-1 overflow-hidden rounded-md border px-2 text-[12px] font-semibold leading-none sm:h-9 sm:gap-1.5 sm:px-3 sm:text-[13px]",
        tone === "groupe" &&
          "border-blue-300 bg-blue-50 text-[var(--Couleurs-Primaire-950,#1E3A8A)]",
        tone === "filiale" && "border-sky-300 bg-sky-50 text-sky-950",
        tone === "devise" && "border-slate-300 bg-white text-slate-800",
        tone === "societe" && "border-emerald-300 bg-emerald-50 text-emerald-900",
        tone === "default" && "border-slate-200 bg-white text-slate-700",
        className,
      )}
      title={label ? `${label} : ${value}` : value}
    >
      {label ? (
        <em
          className={cn(
            "shrink-0 not-italic font-medium text-slate-600",
            labelClassName,
          )}
        >
          {label}
        </em>
      ) : null}
      <strong className="min-w-0 truncate font-bold tracking-tight">
        {value}
      </strong>
    </span>
  );
}

/**
 * Contexte Quitus dans la topbar GIE.
 * Groupe / Filiale / Devise : largeur au contenu (jamais réduites).
 * Société : pleine largeur utile si place, seule pastille qui se tronque sinon.
 */
export default function QuitusContextBar({ className }) {
  const [lien, setLien] = useState(() => getLienQuitus());
  const canManageQuitus = isCompanyAdmin(authService.getUser());

  const refresh = useCallback(() => {
    setLien(getLienQuitus());
  }, []);

  useEffect(() => {
    refresh();
    fetchLienQuitus()
      .then((actuel) => setLien(actuel))
      .catch(() => refresh());
    const onStorage = (e) => {
      if (
        e.key === "gie_quitus_company_links" ||
        e.key === null ||
        e.key === "gie_quitus_societe_id"
      ) {
        refresh();
      }
    };
    window.addEventListener(QUITUS_LIEN_EVENT, refresh);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener(QUITUS_LIEN_EVENT, refresh);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);

  if (!lien?.societeId) {
    // Bouton seulement si l'offre GIE+Quitus est active (évite l'air « demande Quitus »).
    if (!canManageQuitus || authService.getUser()?.withQuitus !== true) {
      return null;
    }
    return (
      <div
        className={cn(
          "topbar-quitus flex min-w-0 flex-1 items-center justify-center",
          className,
        )}
        aria-label="Contexte Quitus"
      >
        <Link
          to="/admin/parametres/entreprise?tab=quitus"
          className="inline-flex h-8 items-center rounded-md border border-slate-300 bg-white px-2.5 text-[12px] font-bold leading-none text-slate-700 no-underline transition-colors hover:bg-slate-50 sm:h-9 sm:px-3 sm:text-[13px]"
          title="Le dossier Quitus sera relié automatiquement après validation de la demande Quitus"
        >
          Quitus en attente
        </Link>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "topbar-quitus flex min-w-0 flex-1 items-center",
        className,
      )}
      aria-label="Contexte Quitus"
    >
      <div className="flex w-full min-w-0 items-center gap-1.5 overflow-hidden sm:gap-2">
        <Puce
          label="Groupe"
          value={lien.groupeLibelle}
          tone="groupe"
          className="hidden shrink-0 md:inline-flex"
        />
        <Puce
          label="Filiale"
          value={countryDisplayLabel(lien.filialeNom) || lien.filialeNom}
          tone="filiale"
          className="hidden shrink-0 sm:inline-flex"
        />
        {/* w-max : prend toute la place du libellé si disponible ; max-w-full + shrink : seule pastille réduite */}
        <Puce
          label="Société"
          value={lien.legalName}
          tone="societe"
          className="min-w-0 w-max max-w-full shrink"
          labelClassName="hidden sm:inline"
        />
        {lien.currencyCode ? (
          <Puce
            label="Devise"
            value={lien.currencyCode}
            tone="devise"
            className="shrink-0"
            labelClassName="hidden sm:inline"
          />
        ) : null}
      </div>
    </div>
  );
}
