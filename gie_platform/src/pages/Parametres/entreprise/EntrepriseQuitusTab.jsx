import React, { useCallback, useEffect, useState } from "react";
import { Link2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import AppToast from "../../../components/ui/AppToast";
import LoadingState from "../../../components/ui/LoadingState";
import authService from "../../../services/authService";
import {
  fetchLienQuitus,
  getLienQuitus,
  syncModulesQuitus,
} from "../../../services/quitusLinkService";
import { MODULE_LABELS } from "../../../constants/routes";

function Badge({ label, value, tone = "default" }) {
  if (!value) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold",
        tone === "societe" && "border-emerald-200 bg-emerald-50 text-emerald-900",
        tone === "default" && "border-slate-200 bg-white text-slate-700",
      )}
    >
      {label ? (
        <em className="not-italic font-medium text-slate-500">{label}</em>
      ) : null}
      <strong className="font-bold">{value}</strong>
    </span>
  );
}

export default function EntrepriseQuitusTab() {
  const [lien, setLien] = useState(() => getLienQuitus());
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState({ open: false, message: "", tone: "success" });
  const [withQuitus, setWithQuitus] = useState(() =>
    Boolean(authService.getUser()?.withQuitus),
  );

  const showToast = useCallback((message, tone = "success") => {
    setToast({ open: true, message, tone });
  }, []);

  const closeToast = useCallback(() => {
    setToast((t) => ({ ...t, open: false }));
  }, []);

  const charger = useCallback(() => {
    setLoading(true);
    return Promise.all([
      fetchLienQuitus().catch(() => getLienQuitus()),
      authService.refreshSession().catch(() => authService.getUser()),
    ])
      .then(([actuel, user]) => {
        setLien(actuel);
        setWithQuitus(Boolean(user?.withQuitus ?? authService.getUser()?.withQuitus));
      })
      .catch((err) => {
        showToast(err.message || "Impossible de charger le dossier Quitus.", "error");
      })
      .finally(() => setLoading(false));
  }, [showToast]);

  useEffect(() => {
    charger();
  }, [charger]);

  const quitusGie = lien?.quitusGie || null;
  const modulesQuitus = Array.isArray(quitusGie?.gie_modules)
    ? quitusGie.gie_modules
    : Array.isArray(lien?.sync?.modules)
      ? lien.sync.modules
      : [];

  const handleSyncModules = async () => {
    setSyncing(true);
    try {
      const result = await syncModulesQuitus();
      if (result.synced) {
        showToast(
          `Modules alignés : ${(result.modules || [])
            .map((k) => MODULE_LABELS[k] || k)
            .join(", ")}.`,
        );
        setLien((prev) =>
          prev
            ? {
                ...prev,
                quitusGie: result.status || prev.quitusGie,
                sync: result,
              }
            : prev,
        );
      } else {
        showToast(
          result.message ||
            (result.reason === "inactive"
              ? "GIE n'est pas actif sur ce dossier Quitus."
              : "Aucun module à synchroniser."),
          "error",
        );
      }
    } catch (err) {
      showToast(err.message || "Synchronisation impossible.", "error");
    } finally {
      setSyncing(false);
    }
  };

  if (loading) {
    return <LoadingState variant="quitus" label="Chargement du dossier Quitus…" />;
  }

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <header className="text-left">
        <h2 className="m-0 text-lg font-bold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
          Comptabilité Quitus
        </h2>
        <p className="m-0 mt-1 text-sm leading-relaxed text-slate-500">
          Le dossier comptable Quitus est lié automatiquement à votre entreprise
          lorsque la demande GIE + Quitus est validée.
        </p>
      </header>

      {!withQuitus ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="m-0 text-sm font-semibold text-slate-800">
            Offre GIE seule
          </p>
          <p className="m-0 mt-1 text-xs leading-relaxed text-slate-600">
            Votre entreprise utilise GIE sans Quitus : aucun dossier comptable
            Quitus n&apos;est associé.           Facturation, produits et finance restent
            indisponibles tant que l&apos;offre GIE + Quitus n&apos;est pas
            souscrite.
          </p>
        </div>
      ) : lien ? (
        <div
          className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3.5"
          aria-live="polite"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="m-0 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-800">
                <Link2 className="size-3.5 shrink-0" aria-hidden />
                Dossier comptable lié
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Badge label="Société" value={lien.legalName} tone="societe" />
                {lien.currencyCode ? (
                  <Badge label="Devise" value={lien.currencyCode} />
                ) : null}
              </div>
            </div>
            <button
              type="button"
              className="pe-btn pe-btn--ghost shrink-0 gap-1.5 text-xs"
              disabled={syncing}
              onClick={handleSyncModules}
            >
              <RefreshCw className="size-3.5" aria-hidden />
              {syncing ? "Sync…" : "Sync modules"}
            </button>
          </div>
          {quitusGie || modulesQuitus.length > 0 ? (
            <div className="mt-3 border-t border-emerald-200/80 pt-3">
              <p className="m-0 text-xs font-bold uppercase tracking-wide text-emerald-800">
                Autorisation Quitus
              </p>
              <p className="m-0 mt-1 text-sm text-emerald-950">
                {quitusGie?.active === false
                  ? "GIE non actif sur ce dossier Quitus."
                  : `GIE autorisé${quitusGie?.source ? ` (${quitusGie.source})` : ""}`}
                {modulesQuitus.length > 0
                  ? ` · modules : ${modulesQuitus
                      .map((k) => MODULE_LABELS[k] || k)
                      .join(", ")}`
                  : ""}
              </p>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="m-0 text-sm font-semibold text-slate-800">
                Dossier Quitus en attente
              </p>
              <p className="m-0 mt-1 text-xs leading-relaxed text-slate-600">
                Votre dossier comptable Quitus n&apos;est pas encore lié. Il
                apparaîtra ici automatiquement dès que la demande sera validée.
              </p>
            </div>
            <button
              type="button"
              className="pe-btn pe-btn--ghost shrink-0 gap-1.5 text-xs"
              onClick={charger}
            >
              <RefreshCw className="size-3.5" aria-hidden />
              Actualiser
            </button>
          </div>
        </div>
      )}

      <AppToast
        open={toast.open}
        message={toast.message}
        tone={toast.tone}
        onClose={closeToast}
      />
    </section>
  );
}
