import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import ExporterButton from "../../components/shared/ExporterButton";
import ListPageHeader from "../../components/ui/ListPageHeader";
import RhListFilterToggle from "../../components/features/ressources-humaines/RhListFilterToggle";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import TablePagination from "../../components/ui/TablePagination";
import BulletinPaiePreviewModal from "../../components/features/ressources-humaines/BulletinPaiePreviewModal";
import {
  getBulletins,
  MOIS_LABELS,
  recalculateBulletins,
  updateBulletinStatut,
} from "../../services/paieService";
import { getEntrepriseSettings } from "../../services/entrepriseService";
import { getExchangeRates } from "../../services/exchangeRateService";
import { SUBSIDIARY_CONTEXT_EVENT } from "../../services/subsidiaryContext";
import { getDeviseForPays } from "../../constants/countriesCurrencies";
import {
  formatCurrency,
  formatTotalsByCurrency,
  payrollMassInCurrency,
} from "../../utils/currency";
import { hasPayrollBreakdown, payrollBreakdown } from "../../utils/payrollBreakdown";
import { getEmployeById } from "../../services/employesService";
import SystemNoticeModal from "../../components/ui/SystemNoticeModal";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import { downloadBulletinPaiePdf } from "../../utils/bulletinPaiePdf";
import { buildPaieListTableColumns } from "./paieListTableColumns";
import authService from "../../services/authService";
import { canCompanyAction } from "../../constants/platformRoles";

const ANNEES = [2026, 2025, 2024];
const DEPARTEMENTS_FILTER = [
  "",
  "Comptabilité",
  "Marketing",
  "Ressources humaines",
  "Informatique",
  "Exploitation",
  "Direction",
  "Ventes",
  "Finance",
  "Juridique",
];

export default function ListePaie() {
  const peutValider = canCompanyAction(authService.getUser(), "paie_valider");
  const [searchParams, setSearchParams] = useSearchParams();
  const employeFilterId = searchParams.get("employeId") || "";
  const now = new Date();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const perPage = 10;
  const [mois, setMois] = useState(now.getMonth() + 1);
  const [annee, setAnnee] = useState(now.getFullYear());
  const [departement, setDepartement] = useState("");
  const [previewBulletin, setPreviewBulletin] = useState(null);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState("");
  const [noticeTitle, setNoticeTitle] = useState("");
  const [employeFilterName, setEmployeFilterName] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pendingValidate, setPendingValidate] = useState(null);
  const [validatingId, setValidatingId] = useState(null);
  const [bulkValidateOpen, setBulkValidateOpen] = useState(false);
  const [bulkValidating, setBulkValidating] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [companyCurrency, setCompanyCurrency] = useState("XOF");
  const [companyCountry, setCompanyCountry] = useState("");
  const [exchange, setExchange] = useState(null);

  const reload = useCallback(() => {
    const filters = { departement: departement || undefined };

    if (employeFilterId) {
      filters.employeId = employeFilterId;
    } else {
      filters.mois = mois;
      filters.annee = annee;
    }

    getBulletins(filters)
      .then(setItems)
      .catch(() => setItems([]));
  }, [mois, annee, departement, employeFilterId]);

  useEffect(() => {
    if (!employeFilterId) {
      setEmployeFilterName("");
      return;
    }
    getEmployeById(employeFilterId)
      .then((e) => setEmployeFilterName(e?.fullName || ""))
      .catch(() => setEmployeFilterName(""));
  }, [employeFilterId]);

  useEffect(() => {
    reload();
    window.addEventListener(SUBSIDIARY_CONTEXT_EVENT, reload);
    return () => window.removeEventListener(SUBSIDIARY_CONTEXT_EVENT, reload);
  }, [reload]);

  useEffect(() => {
    let cancelled = false;
    const loadCurrency = () => {
      Promise.all([
        getEntrepriseSettings({ scoped: true }).catch(() => null),
        getExchangeRates().catch(() => null),
      ]).then(([settings, rates]) => {
        if (cancelled) return;
        setCompanyCurrency(getDeviseForPays(settings?.country) || "XOF");
        setCompanyCountry(settings?.country || "");
        setExchange(rates);
      });
    };
    loadCurrency();
    window.addEventListener(SUBSIDIARY_CONTEXT_EVENT, loadCurrency);
    return () => {
      cancelled = true;
      window.removeEventListener(SUBSIDIARY_CONTEXT_EVENT, loadCurrency);
    };
  }, []);

  useEffect(() => {
    setPage(1);
  }, [mois, annee, departement]);

  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return items.slice(start, start + perPage);
  }, [items, page]);

  const masseSalariale = useMemo(
    () => payrollMassInCurrency(items, companyCurrency, exchange),
    [items, companyCurrency, exchange],
  );
  const breakdown = useMemo(
    () =>
      hasPayrollBreakdown(companyCountry)
        ? payrollBreakdown(items, companyCurrency, exchange)
        : null,
    [companyCountry, items, companyCurrency, exchange],
  );
  const publiesCount = useMemo(
    () => items.filter((b) => b.statut === "Validé" || b.statut === "Payé").length,
    [items],
  );
  const enAttenteCount = useMemo(
    () => items.filter((b) => b.statut === "En attente").length,
    [items],
  );
  const pendingBulletins = useMemo(
    () => items.filter((b) => b.statut === "En attente"),
    [items],
  );

  const exportRows = useMemo(
    () =>
      items.map((b) => ({
        matricule: b.matricule,
        fullName: b.fullName,
        departement: b.departement,
        periode: b.periodeLabel,
        salaireBrut: b.salaireBrut,
        retenues: b.retenues,
        netAPayer: b.netAPayer,
        statut: b.statut,
      })),
    [items],
  );

  const periodeLabel = employeFilterId
    ? employeFilterName
      ? `Historique - ${employeFilterName}`
      : "Historique employé"
    : `${MOIS_LABELS[mois - 1] ?? ""} ${annee}`.trim();

  const handleSendMail = useCallback(
    async (row) => {
      const rowEmail = row.email || "";
      const employeEmail = row.employeId
        ? (await getEmployeById(row.employeId))?.formData?.personnel?.email ||
          ""
        : "";
      const email = rowEmail || employeEmail;

      if (!email) {
        setNoticeTitle("Adresse email manquante");
        setNoticeMessage(
          "Aucun email trouvé pour cet employé. Vérifiez les informations de contact dans la fiche employé."
        );
        setNoticeOpen(true);
        return;
      }

      const subject = `Bulletin de paie ${periodeLabel}`;
      const body = `Bonjour ${row.fullName || ""},\n\nMerci de trouver votre bulletin de paie pour ${periodeLabel}.\n\nCordialement,\nService RH`;
      window.location.href = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    },
    [periodeLabel],
  );

  const handleValidate = useCallback(async (row) => {
    setValidatingId(row.id);
    try {
      const updated = await updateBulletinStatut(row.id, "Validé");
      setItems((prev) =>
        prev.map((b) => (String(b.id) === String(row.id) ? updated || { ...b, statut: "Validé" } : b)),
      );
      setNoticeTitle("Bulletin validé");
      setNoticeMessage(
        `Le bulletin de ${row.fullName} est publié dans l'espace employé.`,
      );
      setNoticeOpen(true);
    } catch (err) {
      setNoticeTitle("Validation impossible");
      setNoticeMessage(err.message || "Impossible de valider ce bulletin.");
      setNoticeOpen(true);
    } finally {
      setValidatingId(null);
      setPendingValidate(null);
    }
  }, []);

  const handleBulkValidate = useCallback(async () => {
    setBulkValidating(true);
    try {
      const results = await Promise.all(
        pendingBulletins.map((b) => updateBulletinStatut(b.id, "Validé")),
      );
      const byId = new Map(results.filter(Boolean).map((b) => [String(b.id), b]));
      setItems((prev) =>
        prev.map((b) => {
          if (b.statut !== "En attente") return b;
          return byId.get(String(b.id)) || { ...b, statut: "Validé" };
        }),
      );
      setNoticeTitle("Bulletins validés");
      setNoticeMessage(
        `${pendingBulletins.length} bulletin(s) publié(s) dans les espaces employés.`,
      );
      setNoticeOpen(true);
    } catch (err) {
      setNoticeTitle("Validation impossible");
      setNoticeMessage(err.message || "Impossible de valider les bulletins.");
      setNoticeOpen(true);
      reload();
    } finally {
      setBulkValidating(false);
      setBulkValidateOpen(false);
    }
  }, [pendingBulletins, reload]);

  const handleRecalculate = useCallback(async () => {
    setRecalculating(true);
    try {
      const payload = employeFilterId
        ? { employeId: employeFilterId }
        : { mois, annee };
      const { updatedCount = 0 } = (await recalculateBulletins(payload)) || {};
      await reload();
      setNoticeTitle("Bulletins recalculés");
      setNoticeMessage(
        `${updatedCount} bulletin(s) en attente repris avec les salaires et règles fiscales actuels.`,
      );
      setNoticeOpen(true);
    } catch (err) {
      setNoticeTitle("Recalcul impossible");
      setNoticeMessage(err.message || "Impossible de recalculer les bulletins.");
      setNoticeOpen(true);
    } finally {
      setRecalculating(false);
    }
  }, [employeFilterId, mois, annee, reload]);

  const columns = useMemo(
    () =>
      buildPaieListTableColumns({
        onView: (row) => setPreviewBulletin(row),
        onSendMail: (row) => handleSendMail(row),
        onDownload: (row) => downloadBulletinPaiePdf(row),
        onValidate: peutValider ? (row) => setPendingValidate(row) : null,
        validatingId,
      }),
    [handleSendMail, validatingId, peutValider],
  );

  return (
    <div className="rh-liste-paie">
      <BulletinPaiePreviewModal
        open={Boolean(previewBulletin)}
        bulletin={previewBulletin}
        onClose={() => setPreviewBulletin(null)}
      />

      <SystemNoticeModal
        open={noticeOpen}
        onClose={() => setNoticeOpen(false)}
        title={noticeTitle}
        message={noticeMessage}
        ariaLabel="Alerte système"
      />

      <ListPageHeader
        className="rh-liste-paie-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              {
                label: "Ressource humaine",
                to: "/admin/rh/tableau-de-bord",
              },
              { label: "Paie", current: true },
            ]}
          />
        }
        title="Gestion de la paie"
        titleTrailing={
          <RhListFilterToggle
            open={filtersOpen}
            onToggle={() => setFiltersOpen((o) => !o)}
            controlsId="rh-paie-filters"
          />
        }
        actions={
          <>
            {enAttenteCount > 0 ? (
              <>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={handleRecalculate}
                  disabled={recalculating || bulkValidating}
                >
                  {recalculating ? "Recalcul..." : "Recalculer"}
                </button>
                {peutValider ? (
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => setBulkValidateOpen(true)}
                    disabled={bulkValidating || recalculating}
                  >
                    Valider tout ({enAttenteCount})
                  </button>
                ) : null}
              </>
            ) : null}
            <ExporterButton
              data={exportRows}
              filename={`bulletins-paie-${periodeLabel.replace(/\s+/g, "-")}.csv`}
              fields={[
                "matricule",
                "fullName",
                "departement",
                "periode",
                "salaireBrut",
                "retenues",
                "netAPayer",
                "statut",
              ]}
              className="btn-outline"
            >
              Exporter
            </ExporterButton>
          </>
        }
      />

      {breakdown ? (
      <div className="rh-paie-summary rh-paie-summary--breakdown">
        <div className="rh-paie-summary__card rh-paie-summary__card--total">
          <span className="rh-paie-summary__label">Masse salariale (brut)</span>
          <strong className="rh-paie-summary__value">
            {breakdown.complete ? formatCurrency(breakdown.masse, breakdown.currency) : "—"}
          </strong>
          <span className="rh-paie-summary__hint">
            {periodeLabel} · {items.length} bulletin{items.length > 1 ? "s" : ""}
            {enAttenteCount > 0 ? ` · ${enAttenteCount} en attente` : ""}
            {breakdown.complete && breakdown.horsBrut
              ? ` · dont ${formatCurrency(breakdown.horsBrut, breakdown.currency)} hors brut`
              : ""}
          </span>
        </div>
        {breakdown.postes.map((poste) => (
          <div key={poste.key} className="rh-paie-summary__card">
            <span className="rh-paie-summary__label">{poste.label}</span>
            <strong className="rh-paie-summary__value">
              {breakdown.complete ? formatCurrency(poste.total, breakdown.currency) : "—"}
            </strong>
            <span className="rh-paie-summary__hint">
              {poste.key === "net"
                ? "reçu par les employés"
                : poste.arrondiBase && breakdown.complete
                  ? `base ${formatCurrency(poste.base, breakdown.currency)} (arrondie au millier)`
                  : poste.key.startsWith("rubrique:") || ["cnss", "its", "vps"].includes(poste.key)
                    ? "part salarié"
                    : "retenu sur les salaires"}
            </span>
          </div>
        ))}
        <div className="rh-paie-summary__card rh-paie-summary__card--aside">
          <span className="rh-paie-summary__label">Charges patronales</span>
          <strong className="rh-paie-summary__value">
            {breakdown.complete ? formatCurrency(breakdown.chargesPatronales, breakdown.currency) : "—"}
          </strong>
          <span className="rh-paie-summary__hint">
            en plus du brut · coût total{" "}
            {breakdown.complete ? formatCurrency(breakdown.coutTotal, breakdown.currency) : "—"}
          </span>
        </div>
      </div>
      ) : (
      <div className="rh-paie-summary">
        <div className="rh-paie-summary__card">
          <span className="rh-paie-summary__label">Masse salariale</span>
          {masseSalariale.mixed ? (
            <span className="rh-paie-summary__breakdown">
              {formatTotalsByCurrency(
                Object.fromEntries(masseSalariale.entries),
                masseSalariale.currency,
              ).join(" · ")}
            </span>
          ) : null}
          <strong className="rh-paie-summary__value">
            {masseSalariale.converted == null
              ? "—"
              : formatCurrency(masseSalariale.converted, masseSalariale.currency)}
          </strong>
          <span className="rh-paie-summary__hint">
            {masseSalariale.mixed
              ? `${periodeLabel} · converti en ${masseSalariale.currency}`
              : periodeLabel}
          </span>
        </div>
        <div className="rh-paie-summary__card">
          <span className="rh-paie-summary__label">Publiés</span>
          <strong className="rh-paie-summary__value">{publiesCount}</strong>
          <span className="rh-paie-summary__hint">
            visibles côté employé
          </span>
        </div>
        <div className="rh-paie-summary__card">
          <span className="rh-paie-summary__label">En attente</span>
          <strong className="rh-paie-summary__value rh-paie-summary__value--warn">
            {enAttenteCount}
          </strong>
          <span className="rh-paie-summary__hint">à valider avant publication</span>
        </div>
      </div>
      )}

      {filtersOpen ? (
      <div id="rh-paie-filters" className="rh-list-filters rh-paie-filters">
        {employeFilterId ? (
          <div className="rh-paie-filter rh-paie-filter--wide rh-list-filter">
            <span>
              Filtre employé actif
              {employeFilterName ? ` : ${employeFilterName}` : ""}
            </span>
            <button
              type="button"
              className="btn-outline"
              onClick={() => {
                searchParams.delete("employeId");
                setSearchParams(searchParams);
              }}
            >
              Voir tous les bulletins (par mois)
            </button>
          </div>
        ) : (
          <>
            <label className="rh-list-filter rh-paie-filter">
              <span>Mois</span>
              <select
                className="crm-select"
                value={mois}
                onChange={(e) => setMois(Number(e.target.value))}
              >
                {MOIS_LABELS.map((label, i) => (
                  <option key={label} value={i + 1}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="rh-list-filter rh-paie-filter">
              <span>Année</span>
              <select
                className="crm-select"
                value={annee}
                onChange={(e) => setAnnee(Number(e.target.value))}
              >
                {ANNEES.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <label className="rh-list-filter rh-paie-filter rh-paie-filter--wide">
          <span>Département</span>
          <select
            className="crm-select"
            value={departement}
            onChange={(e) => setDepartement(e.target.value)}
          >
            <option value="">Tous les départements</option>
            {DEPARTEMENTS_FILTER.filter(Boolean).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
      </div>
      ) : null}

      <ZebraDataTable
        columns={columns}
        rows={paginated}
        getRowKey={(row) => row.id}
      />

      <div className="rh-liste-paie__pagination">
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={items.length}
          perPage={perPage}
          onPageChange={setPage}
          formatRange={(from, to, total) =>
            `Affichage ${from} - ${to} sur ${total} bulletins`
          }
        />
      </div>

      <ConfirmDangerModal
        open={Boolean(pendingValidate)}
        onCancel={() => setPendingValidate(null)}
        onConfirm={() => pendingValidate && handleValidate(pendingValidate)}
        showIcon={false}
        confirmDanger={false}
        title="Valider ce bulletin ?"
        message={
          pendingValidate
            ? `Le bulletin de « ${pendingValidate.fullName} » (${pendingValidate.periodeLabel}) sera publié dans son espace employé.`
            : ""
        }
        confirmLabel={validatingId ? "Validation…" : "Valider"}
      />

      <ConfirmDangerModal
        open={bulkValidateOpen}
        onCancel={() => !bulkValidating && setBulkValidateOpen(false)}
        onConfirm={handleBulkValidate}
        showIcon={false}
        confirmDanger={false}
        title={`Valider ${enAttenteCount} bulletin(s) ?`}
        message="Tous les bulletins en attente de la liste actuelle seront publiés dans les espaces employés."
        confirmLabel={bulkValidating ? "Validation…" : "Tout valider"}
      />
    </div>
  );
}
