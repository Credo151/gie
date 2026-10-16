import React, { useEffect, useMemo, useRef, useState } from "react";
import authService from "../../../services/authService";
import {
  GIE_FINANCE_ROLE,
  PLATFORM_FULL_ACCESS_ROLES,
} from "../../../constants/platformRoles";
import {
  deleteFactureRecue,
  getFactureRecueFichier,
  getTvaControl,
} from "../../../services/tvaControlService";
import {
  formatCurrency,
  formatTotalsByCurrency,
  sortedCurrencyEntries,
} from "../../../utils/currency";
import ConfirmDangerModal from "../../ui/ConfirmDangerModal";
import TvaInvoicesCard from "./TvaInvoicesCard";
import ImportFacturesRecuesModal from "./ImportFacturesRecuesModal";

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

const TVA_WRITER_ROLES = [...PLATFORM_FULL_ACCESS_ROLES, GIE_FINANCE_ROLE];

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

/** Solde par devise : positif = TVA à reverser, négatif = crédit de TVA. */
function BalanceLines({ solde, fallbackCurrency }) {
  const entries = sortedCurrencyEntries(solde, fallbackCurrency);
  if (!entries.length) {
    return <strong>{formatCurrency(0, fallbackCurrency)}</strong>;
  }
  return entries.map(([code, amount]) => (
    <strong key={code} className={amount < 0 ? "is-credit" : amount > 0 ? "is-due" : ""}>
      {formatCurrency(Math.abs(amount), code)}
      <small>{amount < 0 ? "crédit de TVA" : amount > 0 ? "à reverser" : "équilibré"}</small>
    </strong>
  ));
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
  const [notice, setNotice] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  // Filtres déduits de la 1re réponse : inutile de recharger pour cette mise à jour.
  const skipNextLoad = useRef(false);

  const canWrite = TVA_WRITER_ROLES.includes(authService.getUser()?.role);

  useEffect(() => {
    setFilters(null);
    setData(null);
    setNotice("");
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
  }, [companyId, filters?.periode, filters?.annee, filters?.mois, filters?.trimestre, filters?.consolide, reloadKey]);

  const updateFilter = (key, value) => {
    setNotice("");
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
  const importEntities = useMemo(() => {
    const entities = data?.scope.entities || [];
    return data?.scope.consolidated ? entities : entities.slice(0, 1);
  }, [data?.scope]);

  const handleImported = (result) => {
    setImportOpen(false);
    const skipped = result.skipped?.length || 0;
    setNotice(
      `${result.imported} facture${result.imported > 1 ? "s" : ""} importée${result.imported > 1 ? "s" : ""}` +
        (skipped ? ` · ${skipped} déjà enregistrée${skipped > 1 ? "s" : ""}, ignorée${skipped > 1 ? "s" : ""}` : "") +
        ". Ajustez la période si elles n'apparaissent pas.",
    );
    setReloadKey((k) => k + 1);
  };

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

  const confirmDelete = async () => {
    const row = deleting;
    setDeleting(null);
    try {
      await deleteFactureRecue(companyId, row.id);
      setNotice(`Facture ${row.numero} de ${row.tiers} supprimée.`);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err.message || "Suppression impossible");
    }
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

      {notice ? <p className="admin-mail-notice is-success">{notice}</p> : null}
      {error ? <p className="admin-error">{error}</p> : null}

      {!data && loading ? <p className="admin-loading">Chargement…</p> : null}

      {data ? (
        <div className={`admin-tva__body${loading ? " is-loading" : ""}`}>
          <div className="admin-tva__summary">
            <div className="admin-tva__kpi">
              <span>TVA collectée</span>
              {formatTotalsByCurrency(data.totals.collectee, fallbackCurrency).map((line) => (
                <strong key={line}>{line}</strong>
              ))}
              <small>sur les factures émises</small>
            </div>
            <div className="admin-tva__kpi">
              <span>TVA payée</span>
              {formatTotalsByCurrency(data.totals.payee, fallbackCurrency).map((line) => (
                <strong key={line}>{line}</strong>
              ))}
              <small>sur les factures reçues</small>
            </div>
            <div className="admin-tva__kpi admin-tva__kpi--balance">
              <span>Solde (collectée − payée)</span>
              <BalanceLines solde={data.totals.solde} fallbackCurrency={fallbackCurrency} />
            </div>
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
              emptyText={
                canWrite
                  ? "Aucune facture reçue sur cette période. Importez un fichier CSV / Excel ou les factures PDF des fournisseurs."
                  : "Aucune facture reçue sur cette période."
              }
              action={
                canWrite ? (
                  <button type="button" className="btn-primary" onClick={() => setImportOpen(true)}>
                    Importer
                  </button>
                ) : null
              }
              onDelete={canWrite ? setDeleting : null}
              onOpenFile={openFile}
            />
          </div>
        </div>
      ) : null}

      {data && canWrite ? (
        <ImportFacturesRecuesModal
          open={importOpen}
          companyId={companyId}
          entities={importEntities}
          onClose={() => setImportOpen(false)}
          onImported={handleImported}
        />
      ) : null}

      <ConfirmDangerModal
        open={deleting != null}
        title="Supprimer cette facture reçue ?"
        message={
          deleting
            ? `La facture ${deleting.numero} de ${deleting.tiers} sera retirée du contrôle TVA.`
            : ""
        }
        onCancel={() => setDeleting(null)}
        onConfirm={confirmDelete}
      />
    </section>
  );
}
