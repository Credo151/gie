import React, { useEffect, useMemo, useRef, useState } from "react";
import { Receipt, Scale, Wallet } from "lucide-react";
import { getFactureRecueFichier, getTvaControl } from "../../../services/tvaControlService";
import {
  formatTotalsByCurrency,
  sortedCurrencyEntries,
} from "../../../utils/currency";
import TvaInvoicesCard from "./TvaInvoicesCard";

const PERIOD_OPTIONS = [
  { value: "mois", label: "Mois" },
  { value: "trimestre", label: "Trimestre" },
  { value: "annee", label: "Année" },
];

const MONTH_LABELS = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

const QUARTER_LABELS = [
  "T1 (janvier – mars)",
  "T2 (avril – juin)",
  "T3 (juillet – septembre)",
  "T4 (octobre – décembre)",
];

function filtersFromResponse(data) {
  const now = new Date();
  return {
    periode: data.period.type,
    annee: data.period.year,
    mois: data.period.month ?? now.getMonth() + 1,
    trimestre: data.period.quarter ?? Math.floor(now.getMonth() / 3) + 1,
    consolide: data.scope.consolidated,
  };
}

/** Data URL base64 → Blob, sans fetch (data: peut être interdit par la CSP en production). */
function dataUrlToBlob(dataUrl, type) {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
}

const TONS_ICONE = {
  marque: "bg-linear-to-br from-[#6b97ad] to-[#3f6377]",
  orange: "bg-linear-to-br from-amber-400 to-orange-500",
  vert: "bg-linear-to-br from-emerald-400 to-emerald-600",
};

/** Même présentation que les tuiles de la fiche. */
function TuileTva({ Icone, ton, label, lignes, aide }) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200/80 bg-linear-to-br from-white to-slate-50 p-3.5">
      <span
        className={`grid size-11 shrink-0 place-items-center rounded-xl text-white ${TONS_ICONE[ton]}`}
      >
        {Icone ? React.createElement(Icone, { size: 20, "aria-hidden": true }) : null}
      </span>
      <span className="min-w-0">
        {lignes.map((ligne) => (
          <strong
            key={ligne}
            className="block truncate text-[20px] font-extrabold leading-tight text-[#263746]"
          >
            {ligne}
          </strong>
        ))}
        <span className="mt-1 block text-[13px] font-bold text-slate-700">{label}</span>
        {aide ? <span className="block text-[12px] font-medium text-slate-500">{aide}</span> : null}
      </span>
    </div>
  );
}

function aideSolde(solde, fallbackCurrency) {
  const entries = sortedCurrencyEntries(solde, fallbackCurrency);
  if (!entries.length) return "équilibré";
  const [, amount] = entries[0];
  if (amount < 0) return "crédit de TVA";
  if (amount > 0) return "à reverser";
  return "équilibré";
}

/**
 * Contrôle TVA d'une entreprise (portail super-admin) : TVA collectée sur les factures
 * émises, TVA payée sur les factures reçues, solde par devise.
 */
export default function TvaControlSection({ companyId }) {
  const [filters, setFilters] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // Filtres déduits de la 1re réponse : inutile de recharger pour cette mise à jour.
  const skipNextLoad = useRef(false);

  useEffect(() => {
    setFilters(null);
    setData(null);
  }, [companyId]);

  useEffect(() => {
    if (skipNextLoad.current) {
      skipNextLoad.current = false;
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    getTvaControl(companyId, filters || {})
      .then((res) => {
        if (cancelled) return;
        setData(res);
        if (!filters) {
          skipNextLoad.current = true;
          setFilters(filtersFromResponse(res));
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || "Impossible de charger le contrôle TVA");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // `filters` initialisé depuis la 1re réponse : ne pas relancer pour cette mise à jour.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, filters?.periode, filters?.annee, filters?.mois, filters?.trimestre, filters?.consolide]);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const yearOptions = useMemo(() => {
    const years = new Set(data?.availableYears || []);
    years.add(new Date().getFullYear());
    if (filters?.annee) years.add(filters.annee);
    return [...years].sort((a, b) => b - a);
  }, [data?.availableYears, filters?.annee]);

  const fallbackCurrency = data?.scope.entities[0]?.currency || "XOF";
  const showEntity = Boolean(data?.scope.consolidated);
  const openFile = async (row) => {
    // Onglet ouvert pendant le clic : ouvert après l'appel API, il serait bloqué par le navigateur.
    const tab = window.open("", "_blank");
    try {
      const file = await getFactureRecueFichier(companyId, row.id);
      const url = URL.createObjectURL(dataUrlToBlob(file.url, file.type));
      if (tab) {
        tab.location.href = url;
      } else {
        const link = document.createElement("a");
        link.href = url;
        link.download = file.name;
        link.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      tab?.close();
      setError(err.message || "Justificatif indisponible");
    }
  };

  const downloadFile = async (row) => {
    const file = await getFactureRecueFichier(companyId, row.id);
    const url = URL.createObjectURL(dataUrlToBlob(file.url, file.type));
    const lien = document.createElement("a");
    lien.href = url;
    lien.download = file.name || `facture-${row.numero || row.id}.pdf`;
    lien.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  return (
    <section className="admin-card admin-tva">
      <div className="admin-card__head">
        <div>
          <h2>Contrôle TVA</h2>
          <p>
            {data
              ? `${data.period.label} · ${
                  data.scope.consolidated
                    ? `consolidé : siège + ${data.scope.entities.length - 1} filiale${data.scope.entities.length > 2 ? "s" : ""}`
                    : data.scope.entities[0]?.name
                }`
              : "TVA collectée et TVA payée"}
          </p>
        </div>
      </div>

      {filters ? (
        <div className="admin-tva__filters">
          <div className="admin-tva__segmented" role="group" aria-label="Période">
            {PERIOD_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={filters.periode === option.value ? "is-active" : ""}
                aria-pressed={filters.periode === option.value}
                onClick={() => updateFilter("periode", option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>

          {filters.periode === "mois" ? (
            <select
              className="crm-select"
              aria-label="Mois"
              value={filters.mois}
              onChange={(e) => updateFilter("mois", Number(e.target.value))}
            >
              {MONTH_LABELS.map((label, index) => (
                <option key={label} value={index + 1}>
                  {label}
                </option>
              ))}
            </select>
          ) : null}

          {filters.periode === "trimestre" ? (
            <select
              className="crm-select"
              aria-label="Trimestre"
              value={filters.trimestre}
              onChange={(e) => updateFilter("trimestre", Number(e.target.value))}
            >
              {QUARTER_LABELS.map((label, index) => (
                <option key={label} value={index + 1}>
                  {label}
                </option>
              ))}
            </select>
          ) : null}

          <select
            className="crm-select"
            aria-label="Année"
            value={filters.annee}
            onChange={(e) => updateFilter("annee", Number(e.target.value))}
          >
            {yearOptions.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>

          {data?.scope.canConsolidate ? (
            <label className="admin-tva__toggle">
              <input
                type="checkbox"
                checked={filters.consolide}
                onChange={(e) => updateFilter("consolide", e.target.checked)}
              />
              <span>Vue consolidée (siège + filiales)</span>
            </label>
          ) : null}
        </div>
      ) : null}

      {error ? <p className="admin-error">{error}</p> : null}

      {!data && loading ? <p className="admin-loading">Chargement…</p> : null}

      {data ? (
        <div className={`admin-tva__body${loading ? " is-loading" : ""}`}>
          <div className="admin-tva__summary">
            <TuileTva
              Icone={Receipt}
              ton="marque"
              label="TVA collectée"
              lignes={formatTotalsByCurrency(data.totals.collectee, fallbackCurrency)}
              aide="sur les factures émises"
            />
            <TuileTva
              Icone={Wallet}
              ton="orange"
              label="TVA payée"
              lignes={formatTotalsByCurrency(data.totals.payee, fallbackCurrency)}
              aide="sur les factures reçues"
            />
            <TuileTva
              Icone={Scale}
              ton="vert"
              label="Solde"
              lignes={formatTotalsByCurrency(data.totals.solde, fallbackCurrency).map((ligne) =>
                ligne.replace(/^-/, ""),
              )}
              aide={aideSolde(data.totals.solde, fallbackCurrency)}
            />
          </div>

          <div className="admin-tva__cards">
            <TvaInvoicesCard
              title="Factures émises"
              tvaLabel="Total TVA collectée"
              tiersLabel="Client"
              rows={data.emises.rows}
              totalTva={data.emises.totalTva}
              totalMontant={data.emises.totalMontant}
              fallbackCurrency={fallbackCurrency}
              showEntity={showEntity}
              emptyText="Aucune facture émise sur cette période."
              note={
                data.emises.sansTva
                  ? `${data.emises.sansTva} facture${data.emises.sansTva > 1 ? "s" : ""} sans lignes détaillées : TVA non calculable, exclue du total.`
                  : null
              }
            />
            <TvaInvoicesCard
              title="Factures reçues"
              tvaLabel="Total TVA payée"
              tiersLabel="Émetteur"
              rows={data.recues.rows}
              totalTva={data.recues.totalTva}
              totalMontant={data.recues.totalMontant}
              fallbackCurrency={fallbackCurrency}
              showEntity={showEntity}
              emptyText="Aucune facture reçue sur cette période."
              onOpenFile={openFile}
              onDownloadFile={downloadFile}
            />
          </div>
        </div>
      ) : null}
    </section>
  );
}
