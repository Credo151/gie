import React, { useMemo, useState, useSyncExternalStore } from "react";
import { Eye, LogOut } from "lucide-react";
import authService from "../../services/authService";
import { getHomeRouteForUser } from "../../utils/authRedirect";

const subscribe = (listener) => authService.subscribe(listener);
const getSnapshot = () => authService.getStoredUserRaw();

function parseUser(raw) {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Bandeau affiché pendant « Se connecter en tant que » : l'admin du groupe consulte
 * le compte d'une filiale en lecture seule, avec un retour direct à son propre compte.
 */
export default function ImpersonationBanner() {
  const raw = useSyncExternalStore(subscribe, getSnapshot);
  const user = useMemo(() => parseUser(raw), [raw]);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState("");

  const impersonation = user?.impersonation;
  if (!impersonation) return null;

  const handleStop = async () => {
    if (leaving) return;
    setLeaving(true);
    setError("");
    try {
      const { user: origin } = await authService.stopImpersonation();
      // Rechargement complet : plus aucune donnée de la filiale en mémoire.
      window.location.assign(getHomeRouteForUser(origin));
    } catch (err) {
      setLeaving(false);
      setError(err.message || "Impossible de revenir à votre compte.");
    }
  };

  const target = user.companyName || user.fullName || "cette entreprise";

  return (
    <div
      role="status"
      className="mb-3 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-950"
    >
      <Eye className="size-4 shrink-0 text-amber-700" aria-hidden />
      <p className="m-0 min-w-0 flex-1 font-semibold">
        Vous consultez le compte de {target} en lecture seule
        <span className="font-normal text-amber-800">
          {" "}
          — session de {user.email}, ouverte par {impersonation.byName || "l'admin du groupe"}
        </span>
        .
        {error ? <span className="ml-2 font-semibold text-red-700">{error}</span> : null}
      </p>
      <button
        type="button"
        onClick={handleStop}
        disabled={leaving}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md !border !border-amber-400 !bg-white px-3 py-1.5 text-xs font-bold text-amber-950 transition-colors hover:!bg-amber-100 disabled:cursor-wait disabled:opacity-60"
      >
        <LogOut className="size-3.5" aria-hidden />
        {leaving ? "Retour…" : "Revenir à mon compte"}
      </button>
    </div>
  );
}
