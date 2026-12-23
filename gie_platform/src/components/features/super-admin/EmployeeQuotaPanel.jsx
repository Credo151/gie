import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { ADMIN_BASE } from "../../../constants/routes";
import {
  getCompanyEmployeeUsage,
  getDeclaredHeadcount,
  rejectEmployeeCountRequest,
  updateCompanyEmployeeQuota,
  updateDeclaredHeadcount,
} from "../../../services/companiesService";
import { EFFECTIF_LABELS, formatEffectif } from "../../../constants/companyEffectifs";
import Panel from "../../../pages/SuperAdmin/dashboard/Panel";
import Badge from "../../../pages/SuperAdmin/dashboard/Badge";
import { formatNumber } from "../../../pages/SuperAdmin/dashboard/formatters";

const STATUT = {
  unlimited: { ton: "neutre", label: "Illimité" },
  none: { ton: "ok", label: "Dans le quota" },
  near: { ton: "info", label: "Proche du plafond" },
  reached: { ton: "attention", label: "Quota atteint" },
  tolerance: { ton: "attention", label: "Tolérance" },
  blocked: { ton: "danger", label: "Bloqué" },
};

function Chiffre({ label, valeur, aide }) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2.5">
      <span className="block text-[10px] font-bold tracking-wide text-slate-500 uppercase">
        {label}
      </span>
      <strong className="block text-[18px] leading-tight text-slate-900">{valeur}</strong>
      {aide ? <span className="block text-[11px] text-slate-500">{aide}</span> : null}
    </div>
  );
}

const boutonPrincipal = cn(
  "inline-flex h-8 cursor-pointer items-center rounded-lg !border-0 !bg-[#557C91] px-3 text-xs font-semibold !text-white shadow-sm hover:!bg-[#446578]",
  "disabled:cursor-not-allowed disabled:opacity-50",
);
const boutonSecondaire = cn(
  "inline-flex h-8 cursor-pointer items-center rounded-lg !border !border-solid !border-slate-300 !bg-white px-3 text-xs font-semibold text-slate-700 hover:!bg-slate-50",
  "disabled:cursor-not-allowed disabled:opacity-50",
);

/** Effectif déclaré par l'entreprise (tranche du contrat), ses écarts et les demandes de changement. */
function EffectifDeclare({ companyId, onNotify }) {
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState("");

  const appliquer = (next) => {
    setData(next);
    setDraft(next.employeeCount || "");
  };

  useEffect(() => {
    let annule = false;
    getDeclaredHeadcount(companyId)
      .then((next) => {
        if (!annule) appliquer(next);
      })
      .catch(() => {
        if (!annule) setData(null);
      });
    return () => {
      annule = true;
    };
  }, [companyId]);

  if (!data) return null;

  const executer = async (cle, action, succes) => {
    setBusy(cle);
    try {
      appliquer(await action());
      onNotify?.(succes);
    } catch (err) {
      onNotify?.(err.message || "Action impossible.", "error");
    } finally {
      setBusy("");
    }
  };

  const demande = data.request;

  return (
    <div className="space-y-2 border-t border-slate-100 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[12px] font-semibold text-slate-600">Effectif déclaré :</span>
        <strong className="text-[13px] text-slate-900">
          {data.employeeCountLabel || "Non renseigné"}
        </strong>
        {data.mismatch ? (
          <Badge ton="attention">
            Écart : {formatNumber(data.billableCount)} employés ({formatEffectif(data.actualBand)})
          </Badge>
        ) : null}
      </div>

      {demande ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
          <p className="m-0 text-[13px] text-amber-900">
            <strong>Demande en attente :</strong> {data.employeeCountLabel || "non renseigné"} →{" "}
            <strong>{demande.label}</strong>
            {demande.requestedBy ? ` · par ${demande.requestedBy}` : ""}
          </p>
          {demande.message ? (
            <p className="m-0 mt-1 text-[12px] text-amber-800">« {demande.message} »</p>
          ) : null}
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              className={boutonPrincipal}
              disabled={Boolean(busy)}
              onClick={() =>
                executer(
                  "accepter",
                  () => updateDeclaredHeadcount(companyId, demande.value),
                  "Demande acceptée : l'entreprise est notifiée.",
                )
              }
            >
              {busy === "accepter" ? "…" : "Accepter"}
            </button>
            <button
              type="button"
              className={boutonSecondaire}
              disabled={Boolean(busy)}
              onClick={() =>
                executer(
                  "refuser",
                  () => rejectEmployeeCountRequest(companyId),
                  "Demande refusée : l'entreprise est notifiée.",
                )
              }
            >
              {busy === "refuser" ? "…" : "Refuser"}
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-[180px] flex-col gap-1 text-[12px] font-semibold text-slate-600">
          Corriger l'effectif déclaré
          <select
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-[13px] text-slate-900"
          >
            <option value="">— Sélectionner —</option>
            {Object.entries(EFFECTIF_LABELS).map(([valeur, label]) => (
              <option key={valeur} value={valeur}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={boutonPrincipal}
          disabled={Boolean(busy) || !draft || draft === data.employeeCount}
          onClick={() =>
            executer(
              "corriger",
              () => updateDeclaredHeadcount(companyId, draft),
              "Effectif déclaré mis à jour.",
            )
          }
        >
          {busy === "corriger" ? "Enregistrement…" : "Enregistrer"}
        </button>
      </div>
    </div>
  );
}

/** Quota d'employés facturables : défini sur le siège, consolidé sur tout le groupe. */
export default function EmployeeQuotaPanel({ companyId, demo = false, onNotify, delay = 0 }) {
  const [usage, setUsage] = useState(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    if (demo) return;
    getCompanyEmployeeUsage(companyId)
      .then((data) => {
        setUsage(data);
        setDraft(data.quota == null ? "" : String(data.quota));
        setError("");
      })
      .catch((err) => setError(err.message || "Quota indisponible."));
  }, [companyId, demo]);

  useEffect(() => {
    load();
  }, [load]);

  if (demo) return null;

  const estRacine = usage && String(usage.rootCompanyId) === String(companyId);
  const statut = usage?.quota == null ? STATUT.unlimited : STATUT[usage?.alertLevel] || STATUT.none;
  const quotaActuel = usage?.quota == null ? "" : String(usage.quota);
  const modifie = draft.trim() !== quotaActuel;

  const handleSave = async () => {
    setSaving(true);
    try {
      const next = await updateCompanyEmployeeQuota(companyId, draft.trim() || null);
      setUsage(next);
      setDraft(next.quota == null ? "" : String(next.quota));
      onNotify?.(
        next.quota == null ? "Quota retiré : effectif illimité." : "Quota d'employés enregistré.",
      );
    } catch (err) {
      onNotify?.(err.message || "Impossible d'enregistrer le quota.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel
      title="Effectif et quota d'employés"
      delay={delay}
      action={usage ? <Badge ton={statut.ton}>{statut.label}</Badge> : null}
    >
      {error ? (
        <p className="m-0 text-[13px] text-red-600">{error}</p>
      ) : !usage ? (
        <p className="m-0 text-[13px] text-slate-500">Chargement…</p>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
            <Chiffre
              label="Effectif facturable"
              valeur={formatNumber(usage.current)}
              aide={
                usage.entitiesCount > 1
                  ? `sur ${formatNumber(usage.entitiesCount)} entités du groupe`
                  : "actifs et en congé"
              }
            />
            <Chiffre
              label="Pic du mois"
              valeur={formatNumber(usage.peak)}
              aide={`période ${usage.period}`}
            />
            <Chiffre
              label="Quota"
              valeur={usage.quota == null ? "∞" : formatNumber(usage.quota)}
              aide={
                usage.quota == null
                  ? "aucune limite"
                  : `blocage au-delà de ${formatNumber(usage.hardLimit)} (+${usage.tolerancePct} %)`
              }
            />
            <Chiffre
              label="Surplus"
              valeur={formatNumber(usage.overage || 0)}
              aide={usage.overage > 0 ? "à facturer ou passer à l'offre supérieure" : "aucun"}
            />
          </div>

          {estRacine ? (
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex min-w-[180px] flex-col gap-1 text-[12px] font-semibold text-slate-600">
                Employés inclus dans l'offre
                <input
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  value={draft}
                  placeholder="Illimité"
                  onChange={(e) => setDraft(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-[13px] text-slate-900"
                />
              </label>
              <button
                type="button"
                disabled={saving || !modifie}
                onClick={handleSave}
                className={cn(
                  "inline-flex h-9 cursor-pointer items-center rounded-lg !border-0 !bg-[#557C91] px-3 text-xs font-semibold !text-white shadow-sm hover:!bg-[#446578]",
                  "disabled:cursor-not-allowed disabled:opacity-50",
                )}
              >
                {saving ? "Enregistrement…" : "Enregistrer"}
              </button>
              <span className="text-[11px] text-slate-500">
                Laissez vide pour un effectif illimité.
              </span>
            </div>
          ) : (
            <p className="m-0 text-[12px] text-slate-500">
              Le quota couvre tout le groupe et se règle sur le siège :{" "}
              <Link
                to={`${ADMIN_BASE}/entreprises/${usage.rootCompanyId}`}
                className="font-semibold text-[#3f6377] no-underline hover:underline"
              >
                {usage.rootCompanyName}
              </Link>
              .
            </p>
          )}

          <EffectifDeclare companyId={companyId} onNotify={onNotify} />
        </div>
      )}
    </Panel>
  );
}
