import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link2, Link2Off, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import AppToast from "../../../components/ui/AppToast";
import ConfirmDangerModal from "../../../components/ui/ConfirmDangerModal";
import LoadingState from "../../../components/ui/LoadingState";
import authService from "../../../services/authService";
import {
  clearLienQuitus,
  fetchLienQuitus,
  getLienQuitus,
  listSocietesQuitusPourLien,
  saveLienQuitus,
  syncModulesQuitus,
} from "../../../services/quitusLinkService";
import { MODULE_LABELS } from "../../../constants/routes";

function Badge({ label, value, tone = "default" }) {
  if (!value) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold",
        tone === "groupe" &&
          "border-blue-200 bg-blue-50 text-[var(--Couleurs-Primaire-950,#1E3A8A)]",
        tone === "filiale" && "border-sky-200 bg-sky-50 text-sky-900",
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

function ApercuDossierCompta({ societe }) {
  if (!societe) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
      <p className="m-0 mb-2 text-[11px] font-medium text-slate-500">
        Dossier comptable Quitus (distinct de la structure Groupe / Filiale GIE)
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="groupe" value={societe.groupeLibelle || "Groupe"} />
        <Badge
          label="Pays"
          value={societe.filialeNom || societe.filialeCode}
          tone="filiale"
        />
        <Badge label="Société" value={societe.legalName} tone="societe" />
        {societe.currencyCode ? (
          <Badge label="Devise" value={societe.currencyCode} />
        ) : null}
      </div>
    </div>
  );
}

export default function EntrepriseQuitusTab() {
  const [societes, setSocietes] = useState([]);
  const [lien, setLien] = useState(() => getLienQuitus());
  const [choixId, setChoixId] = useState(() => getLienQuitus()?.societeId || "");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dissocierOpen, setDissocierOpen] = useState(false);
  const [toast, setToast] = useState({ open: false, message: "", tone: "success" });

  const showToast = useCallback((message, tone = "success") => {
    setToast({ open: true, message, tone });
  }, []);

  const closeToast = useCallback(() => {
    setToast((t) => ({ ...t, open: false }));
  }, []);

  const [withQuitus, setWithQuitus] = useState(() =>
    Boolean(authService.getUser()?.withQuitus),
  );
  const [syncing, setSyncing] = useState(false);

  const charger = useCallback(() => {
    setLoading(true);
    return Promise.all([
      listSocietesQuitusPourLien().catch(() => []),
      fetchLienQuitus().catch(() => getLienQuitus()),
      authService.refreshSession().catch(() => authService.getUser()),
    ])
      .then(([liste, actuel, user]) => {
        setSocietes(liste);
        setLien(actuel);
        if (actuel?.societeId) setChoixId(actuel.societeId);
        setWithQuitus(Boolean(user?.withQuitus ?? authService.getUser()?.withQuitus));
      })
      .catch((err) => {
        showToast(err.message || "Impossible de charger les sociétés Quitus.", "error");
        setSocietes([]);
      })
      .finally(() => setLoading(false));
  }, [showToast]);

  useEffect(() => {
    charger();
  }, [charger]);

  const societeChoisie = useMemo(
    () => societes.find((s) => String(s.id) === String(choixId)) || null,
    [societes, choixId],
  );

  const groupes = useMemo(() => {
    const map = new Map();
    for (const s of societes) {
      if (!map.has(s.groupeId)) {
        map.set(s.groupeId, {
          id: s.groupeId,
          libelle: s.groupeLibelle || s.groupeId || "Autres",
        });
      }
    }
    return [...map.values()];
  }, [societes]);

  const dejaAssocie = Boolean(lien?.societeId);
  const memeChoix = dejaAssocie && String(lien.societeId) === String(choixId);
  const quitusGie = lien?.quitusGie || null;
  const modulesQuitus = Array.isArray(quitusGie?.gie_modules)
    ? quitusGie.gie_modules
    : Array.isArray(lien?.sync?.modules)
      ? lien.sync.modules
      : [];

  const handleEnregistrer = async (event) => {
    event.preventDefault();
    if (!societeChoisie) {
      showToast("Choisissez une société Quitus.", "error");
      return;
    }
    setSaving(true);
    try {
      const enregistre = await saveLienQuitus(societeChoisie);
      setLien(enregistre);
      setWithQuitus(true);
      const sync = enregistre?.sync;
      if (sync?.synced) {
        showToast(
          `Société Quitus associée. Modules activés : ${(sync.modules || [])
            .map((k) => MODULE_LABELS[k] || k)
            .join(", ")}.`,
        );
      } else {
        showToast("Société Quitus associée avec succès.");
      }
    } catch (err) {
      showToast(err.message || "Enregistrement impossible.", "error");
    } finally {
      setSaving(false);
    }
  };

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

  const confirmerDissocier = async () => {
    try {
      await clearLienQuitus();
      setLien(null);
      setChoixId("");
      setDissocierOpen(false);
      showToast("Lien Quitus dissocié.");
    } catch (err) {
      showToast(err.message || "Dissociation impossible.", "error");
    }
  };

  if (loading) {
    return <LoadingState variant="quitus" label="Chargement des sociétés Quitus…" />;
  }

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <header className="text-left">
        <h2 className="m-0 text-lg font-bold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
          Comptabilité Quitus
        </h2>
        <p className="m-0 mt-1 text-sm leading-relaxed text-slate-500">
          Associez un dossier Quitus pour la compta et débloquer Factures /
          Produits / Finance. La structure Groupe / Filiale reste gérée dans
          l&apos;onglet Info entreprise (GIE).
        </p>
      </header>

      {!withQuitus ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="m-0 text-sm font-semibold text-slate-800">
            Offre GIE seule
          </p>
          <p className="m-0 mt-1 text-xs leading-relaxed text-slate-600">
            GIE fonctionne sans cet onglet. Facturation, produits et finance
            restent indisponibles tant qu&apos;aucun dossier Quitus n&apos;est
            associé (offre GIE + Quitus).
          </p>
        </div>
      ) : null}

      {lien ? (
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
                <Badge tone="groupe" value={lien.groupeLibelle || "Groupe"} />
                <Badge label="Pays" value={lien.filialeNom} tone="filiale" />
                <Badge label="Société" value={lien.legalName} tone="societe" />
                {lien.currencyCode ? (
                  <Badge label="Devise" value={lien.currencyCode} />
                ) : null}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                type="button"
                className="pe-btn pe-btn--ghost gap-1.5 text-xs"
                disabled={syncing}
                onClick={handleSyncModules}
              >
                <RefreshCw className="size-3.5" aria-hidden />
                {syncing ? "Sync…" : "Sync modules"}
              </button>
              <button
                type="button"
                className="pe-btn pe-btn--ghost gap-1.5 text-xs text-red-700"
                onClick={() => setDissocierOpen(true)}
              >
                <Link2Off className="size-3.5" aria-hidden />
                Dissocier
              </button>
            </div>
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
          <p className="m-0 text-sm font-semibold text-slate-800">
            Aucune société Quitus associée
          </p>
          <p className="m-0 mt-1 text-xs leading-relaxed text-slate-600">
            Associez un dossier Quitus pour la compta et débloquer Factures /
            Produits / Finance. GIE continue normalement sans ce lien.
          </p>
        </div>
      )}

      <form
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
        onSubmit={handleEnregistrer}
      >
        <div className="flex flex-col gap-3.5">
          {societes.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-3">
              <p className="m-0 text-sm font-semibold text-slate-800">
                Aucun dossier Quitus disponible pour cette entreprise
              </p>
              <p className="m-0 mt-1 text-xs leading-relaxed text-slate-600">
                Créez ou activez le dossier côté Quitus, puis cliquez sur
                Actualiser. Aucun dossier d&apos;un autre groupe n&apos;est
                proposé ici.
              </p>
            </div>
          ) : (
            <div>
              <label
                className="mb-1.5 block text-xs font-semibold text-[var(--Couleurs-Primaire-950,#1E3A8A)]"
                htmlFor="pe-quitus-societe"
              >
                Société Quitus
              </label>
              <select
                id="pe-quitus-societe"
                className="box-border w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[var(--brand-primary,#2563EB)] focus:ring-2 focus:ring-[var(--brand-primary,#2563EB)]/20"
                value={choixId}
                onChange={(e) => setChoixId(e.target.value)}
              >
                <option value="">— Choisir une société —</option>
                {groupes.map((groupe) => (
                  <optgroup key={groupe.id} label={groupe.libelle}>
                    {societes
                      .filter((s) => s.groupeId === groupe.id)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.filialeNom || s.filialeCode} · {s.legalName}
                          {s.currencyCode ? ` (${s.currencyCode})` : ""}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </div>
          )}

          {societeChoisie ? <ApercuDossierCompta societe={societeChoisie} /> : null}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3.5">
            <button
              type="button"
              className="pe-btn pe-btn--ghost gap-1.5 px-3 py-2 text-sm"
              onClick={charger}
            >
              <RefreshCw className="size-3.5" aria-hidden />
              Actualiser
            </button>
            <button
              type="submit"
              className="pe-btn pe-btn--primary gap-1.5 px-4 py-2 text-sm font-bold"
              disabled={saving || !choixId || memeChoix || societes.length === 0}
            >
              <Link2 className="size-3.5" aria-hidden />
              {saving ? "Association…" : memeChoix ? "Déjà associée" : "Associer"}
            </button>
          </div>
        </div>
      </form>

      <ConfirmDangerModal
        open={dissocierOpen}
        onCancel={() => setDissocierOpen(false)}
        onConfirm={confirmerDissocier}
        title="Dissocier ce dossier Quitus ?"
        message={
          lien
            ? `Retirer le lien avec « ${lien.legalName || "cette société"} » ? Facturation, produits et finance ne suivront plus ce dossier comptable. La structure Groupe / Filiale GIE n’est pas modifiée.`
            : "Retirer le lien Quitus de cette entreprise GIE ?"
        }
        confirmLabel="Dissocier"
        cancelLabel="Annuler"
        ariaLabel="Confirmer la dissociation Quitus"
      />

      <AppToast
        open={toast.open}
        message={toast.message}
        tone={toast.tone}
        onClose={closeToast}
      />
    </section>
  );
}
