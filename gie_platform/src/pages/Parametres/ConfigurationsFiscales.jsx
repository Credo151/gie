import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchFiscalSettings,
  getFiscalConfig,
  saveFiscalSettings,
} from "../../services/fiscalConfigService";
import PaiementTableTab from "./paiements/PaiementTableTab";
import FiscalGeneralTab from "./fiscales/FiscalGeneralTab";
import FiscalMentionsTab from "./fiscales/FiscalMentionsTab";
import CotisationModal from "./fiscales/CotisationModal";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import BulletinPaiePreviewModal from "../../components/features/ressources-humaines/BulletinPaiePreviewModal";
import { IconRhPaieEye } from "../../components/icons/RhPaieIcons";
import {
  NATURE_LABELS,
  TYPE_LABELS,
  baremeSummary,
  computePayroll,
  formatMoney,
  normalizeCotisations,
  rubriqueBaseSummary,
} from "../../utils/payroll";
import { resolveBulletinTemplateId } from "../../payroll/bulletinTemplates";
import { countryDisplayLabel } from "../../utils/countryFlag";
import {
  IconFiscalGeneral,
  IconFiscalFacturation,
  IconFiscalPaie,
  IconFiscalMentions,
} from "./fiscales/fiscalIcons";
import "../../styles/produits.css";
import "../../styles/parametres-entreprise.css";
import "../../styles/parametres-paiements.css";
import "../../styles/parametres-fiscales.css";

/** Salaire mensuel d'exemple par devise (250 000 sinon). */
const SAMPLE_SALARY = {
  EUR: 2500,
  CAD: 5000,
  GHS: 5000,
  ZMW: 10_000,
  INR: 120_000,
  KES: 100_000,
  CDF: 1_000_000,
};

/** Configuration fictive d'une entreprise du pays du modèle. */
const presetConfig = (preset) => ({
  general: { pays: preset.country, devise: preset.devise, arrondi: preset.arrondi },
  cotisations: preset.cotisations,
});

/** Bulletin fictif pour prévisualiser le rendu des rubriques courantes. */
function buildPreviewBulletin(config) {
  const general = config?.general || {};
  const salaireBase = SAMPLE_SALARY[String(general.devise || "").toUpperCase()] || 250_000;
  const cotisations = (config?.cotisations || []).flatMap((rubrique) => {
    try {
      return normalizeCotisations([rubrique]);
    } catch {
      return [];
    }
  });
  const payroll = computePayroll({ salaireBase }, cotisations, {
    decimales: general.arrondi === "2decimales" ? 2 : 0,
    arrondiNet: Number(general.arrondiNet) || 0,
  });
  const bulletinTemplateId = resolveBulletinTemplateId({
    bulletinTemplateId: general.bulletinTemplateId,
    pays: general.pays,
  });
  const now = new Date();
  const periodeLabel = now.toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
  });

  return {
    id: "fiscal-preview",
    fullName: "Exemple SALARIÉ",
    matricule: "00001",
    poste: "Poste exemple",
    departement: "RH",
    periodeLabel: periodeLabel.charAt(0).toUpperCase() + periodeLabel.slice(1),
    datePaiement: now.toLocaleDateString("fr-FR"),
    statut: "Aperçu",
    salaireBrut: payroll.salaireBrut,
    retenues: payroll.retenues,
    netAPayer: payroll.netAPayer,
    chargesPatronales: payroll.chargesPatronales,
    coutSalarialTotal: payroll.coutSalarialTotal,
    bulletinTemplateId,
    pays: general.pays,
    mentionsBulletin: config?.mentions?.bulletin || "",
    fiscalSnapshot: {
      cotisations: payroll.lines,
      salaireBase: payroll.salaireBase,
      gains: payroll.gains,
      retenuesEmploye: payroll.retenuesEmploye,
      gainsNonSoumis: payroll.gainsNonSoumis,
      arrondi: payroll.arrondi,
      decimales: payroll.decimales,
      devise: general.devise,
      pays: general.pays,
      bulletinTemplateId,
    },
  };
}

const TABS = [
  { id: "general", label: "Général", Icon: IconFiscalGeneral },
  { id: "facturation", label: "Facturation", Icon: IconFiscalFacturation },
  { id: "paie", label: "Paie", Icon: IconFiscalPaie },
  { id: "mentions", label: "Mentions", Icon: IconFiscalMentions },
];

const TAXE_FIELDS = [
  { key: "nom", label: "Nom de la taxe", required: true, placeholder: "Ex. TVA" },
  { key: "taux", label: "Taux (%)", required: true, placeholder: "18" },
  {
    key: "defaut",
    label: "Taxe par défaut",
    type: "select",
    options: ["Non", "Oui"],
  },
  { key: "statut", label: "Statut", type: "select", options: ["Actif", "Inactif"] },
];

const percentCell = (value) =>
  value != null && String(value).trim() !== "" ? `${value} %` : "—";

const partCell = (value) => (Number(value) > 0 ? `${value} %` : "—");

const amountCell = (value, general) =>
  Number(value) > 0
    ? formatMoney(Number(value), general?.devise, general?.arrondi === "2decimales" ? 2 : 0)
    : "—";

function savedMessage(data) {
  const count = Number(data?.bulletinsRecalcules) || 0;
  if (!count) return "Configuration enregistrée.";
  return `Configuration enregistrée · ${count} bulletin${count > 1 ? "s" : ""} en attente recalculé${count > 1 ? "s" : ""}.`;
}

export default function ConfigurationsFiscales() {
  const [activeTab, setActiveTab] = useState("general");
  const [config, setConfig] = useState(() => getFiscalConfig());
  const [presets, setPresets] = useState([]);
  const [company, setCompany] = useState({ country: "", preset: null });
  const [shownPreset, setShownPreset] = useState(null);
  const [status, setStatus] = useState(null);
  const [pendingPreset, setPendingPreset] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const configRef = useRef(config);

  const applyConfig = (next) => {
    configRef.current = next;
    setConfig(next);
  };

  useEffect(() => {
    let cancelled = false;
    fetchFiscalSettings()
      .then((data) => {
        if (cancelled) return;
        applyConfig(data.config);
        setPresets(data.presets || []);
        setCompany({ country: data.country || "", preset: data.companyPreset || null });
      })
      .catch((err) => {
        if (!cancelled) setStatus({ type: "error", message: err.message });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const updateConfig = useCallback((patch) => {
    const previous = configRef.current;
    applyConfig({ ...previous, ...patch });
    setStatus({ type: "saving", message: "Enregistrement…" });
    saveFiscalSettings(configRef.current)
      .then((data) => {
        applyConfig(data.config);
        setStatus({ type: "saved", message: savedMessage(data) });
      })
      .catch((err) => {
        applyConfig(previous);
        setStatus({ type: "error", message: err.message });
      });
  }, []);

  const updateSection = useCallback(
    (section, value) => updateConfig({ [section]: value }),
    [updateConfig],
  );

  const applyPreset = (preset) => {
    updateConfig({ cotisations: preset.cotisations });
  };

  const handleTaxesChange = useCallback(
    (rows) => {
      const withSingleDefault = rows.map((row) => {
        if (row.defaut !== "Oui") return { ...row, defaut: "Non" };
        return row;
      });
      const lastDefaultId = [...withSingleDefault]
        .reverse()
        .find((r) => r.defaut === "Oui")?.id;
      const normalized = withSingleDefault.map((row) => ({
        ...row,
        defaut: row.id === lastDefaultId ? "Oui" : "Non",
      }));
      updateSection("taxes", normalized);
    },
    [updateSection],
  );

  const previewBulletin = useMemo(() => buildPreviewBulletin(config), [config]);
  const shownPresetConfig = useMemo(() => (shownPreset ? presetConfig(shownPreset) : null), [shownPreset]);
  const shownPresetBulletin = useMemo(
    () => (shownPresetConfig ? buildPreviewBulletin(shownPresetConfig) : null),
    [shownPresetConfig],
  );
  const companyPreset = presets.find((p) => p.country === company.preset) || null;
  // Les rubriques d'un autre pays se consultent, mais ne s'appliquent pas à l'entreprise.
  const canApplyShownPreset =
    Boolean(shownPreset) && (!company.country || shownPreset.country === company.preset);

  const paieExtraActions = (
    <div className="fiscal-paie-actions">
      {presets.length > 0 ? (
        <select
          className="crm-select fiscal-preset-select"
          value=""
          aria-label="Voir le modèle d'un pays"
          title="Voir le modèle d'un pays"
          onChange={(e) =>
            setShownPreset(presets.find((p) => p.country === e.target.value) || null)
          }
        >
          <option value="">Modèle…</option>
          {presets.map((preset) => (
            <option key={preset.country} value={preset.country}>
              {countryDisplayLabel(preset.country)}
            </option>
          ))}
        </select>
      ) : null}
      {companyPreset ? (
        <button
          type="button"
          className="btn-outline fiscal-preview-btn"
          onClick={() => setPendingPreset(companyPreset)}
          title={`Remplacer les rubriques par celles du modèle ${countryDisplayLabel(companyPreset.country)}`}
        >
          <span>Recharger le modèle de mon pays</span>
        </button>
      ) : null}
      <button
        type="button"
        className="btn-outline fiscal-preview-btn"
        onClick={() => setPreviewOpen(true)}
        disabled={!config.cotisations?.length}
        title={
          config.cotisations?.length
            ? "Aperçu du bulletin avec les rubriques actuelles"
            : "Ajoutez des rubriques pour prévisualiser"
        }
      >
        <IconRhPaieEye />
        <span>Aperçu</span>
      </button>
    </div>
  );

  return (
    <div className="pp-page">
      <nav className="pp-tabs" aria-label="Configurations fiscales">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`pp-tab${isActive ? " is-active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
              aria-current={isActive ? "page" : undefined}
            >
              <tab.Icon className="pp-tab__icon" />
              <span className="pp-tab__label">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {status ? (
        <p className={`fiscal-save-status fiscal-save-status--${status.type}`} role="status">
          {status.message}
        </p>
      ) : null}

      <div className="pp-tab-panel">
        {activeTab === "general" ? (
          <FiscalGeneralTab value={config.general} />
        ) : null}

        {activeTab === "facturation" ? (
          <PaiementTableTab
            title="Taxe"
            newLabel="Nouvelle taxe"
            exportFilename="taxes-facturation.csv"
            exportFields={["nom", "taux", "defaut", "statut"]}
            rows={config.taxes}
            onChange={handleTaxesChange}
            nameKey="nom"
            idPrefix="tax"
            emptyLabel="Aucune taxe configurée."
            deleteScopeLabel="configuration fiscale"
            fields={TAXE_FIELDS}
            mapImported={(row) => ({
              nom: row.nom || row.Nom || row["Nom de la taxe"],
              taux: row.taux || row.Taux || "0",
              defaut: row.defaut === "Oui" || row.Défaut === "Oui" ? "Oui" : "Non",
              statut: row.statut || row.Statut || "Actif",
            })}
            columns={[
              { key: "nom", header: "Nom", render: (row) => row.nom },
              {
                key: "taux",
                header: "Taux",
                render: (row) => percentCell(row.taux),
              },
              {
                key: "defaut",
                header: "Défaut",
                align: "center",
                render: (row) => (row.defaut === "Oui" ? "Oui" : "Non"),
              },
            ]}
          />
        ) : null}

        {activeTab === "paie" ? (
          <PaiementTableTab
            title="Rubrique"
            newLabel="Nouvelle rubrique"
            exportFilename="rubriques-paie.csv"
            exportFields={[
              "nom",
              "nature",
              "type",
              "partSalariale",
              "partPatronale",
              "montantSalarial",
              "montantPatronal",
              "plafond",
              "statut",
            ]}
            rows={config.cotisations}
            onChange={(rows) => updateSection("cotisations", rows)}
            nameKey="nom"
            idPrefix="cot"
            emptyLabel="Aucune rubrique de paie configurée."
            deleteScopeLabel="configuration fiscale"
            ItemModal={CotisationModal}
            extraActions={paieExtraActions}
            mapImported={(row) => ({
              nom: row.nom || row.Nom || row["Nom de la cotisation"],
              type: "taux",
              partSalariale:
                row.partSalariale || row["Part salarié"] || row.Salariale || "0",
              partPatronale:
                row.partPatronale || row["Part employeur"] || row.Patronale || "0",
              statut: row.statut || row.Statut || "Actif",
            })}
            columns={[
              {
                key: "nom",
                header: "Rubrique",
                render: (row) => (
                  <span className="fiscal-cotisation-type">
                    {row.nom}
                    <small>{NATURE_LABELS[row.nature] || NATURE_LABELS.cotisation}</small>
                  </span>
                ),
              },
              {
                key: "type",
                header: "Calcul",
                render: (row) => (
                  <span className="fiscal-cotisation-type">
                    {TYPE_LABELS[row.type] || TYPE_LABELS.taux}
                    <small>{rubriqueBaseSummary(row)}</small>
                  </span>
                ),
              },
              {
                key: "partSalariale",
                header: "Salarié",
                render: (row) => {
                  if (row.type === "bareme") {
                    return (
                      <span className="fiscal-bareme-summary">
                        {baremeSummary(row.tranches)
                          .split(" · ")
                          .map((part) => (
                            <span key={part}>{part}</span>
                          ))}
                      </span>
                    );
                  }
                  if (row.type === "fixe") return amountCell(row.montantSalarial, config.general);
                  return partCell(row.partSalariale);
                },
              },
              {
                key: "partPatronale",
                header: "Employeur",
                render: (row) => {
                  if (row.type === "bareme") return "—";
                  if (row.type === "fixe") return amountCell(row.montantPatronal, config.general);
                  return partCell(row.partPatronale);
                },
              },
            ]}
          />
        ) : null}

        {activeTab === "mentions" ? (
          <FiscalMentionsTab
            value={config.mentions}
            onChange={(value) => updateSection("mentions", value)}
          />
        ) : null}
      </div>

      <ConfirmDangerModal
        open={Boolean(pendingPreset)}
        onCancel={() => setPendingPreset(null)}
        onConfirm={() => {
          applyPreset(pendingPreset);
          setPendingPreset(null);
        }}
        title={pendingPreset ? `Appliquer le modèle ${countryDisplayLabel(pendingPreset.country)} ?` : ""}
        message={
          pendingPreset
            ? `Les rubriques de paie actuelles seront remplacées par celles du modèle ${countryDisplayLabel(pendingPreset.country)} (${[
                ...new Set(pendingPreset.cotisations.map((c) => c.nom)),
              ].join(", ")}). Les taux sont ceux du droit commun : à faire valider par votre comptable. Les bulletins en attente seront recalculés.`
            : ""
        }
        confirmLabel="Appliquer"
      />

      <BulletinPaiePreviewModal
        open={previewOpen}
        bulletin={previewBulletin}
        fiscalConfigOverride={config}
        onClose={() => setPreviewOpen(false)}
      />

      <BulletinPaiePreviewModal
        open={Boolean(shownPreset)}
        bulletin={shownPresetBulletin}
        fiscalConfigOverride={shownPresetConfig}
        entrepriseOverride={{ companyName: "Entreprise exemple", country: shownPreset?.country }}
        onClose={() => setShownPreset(null)}
        notice={
          canApplyShownPreset
            ? `Modèle ${countryDisplayLabel(shownPreset?.country)} : taux du droit commun, à faire valider par votre comptable.`
            : `Modèle ${countryDisplayLabel(shownPreset?.country)}, pour consultation. Pays de votre entreprise : ${countryDisplayLabel(company.country)}. Seul le modèle de ce pays peut être appliqué.`
        }
        action={
          canApplyShownPreset ? (
            <button
              type="button"
              className="rh-payslip-action rh-payslip-action--outline"
              onClick={() => {
                setPendingPreset(shownPreset);
                setShownPreset(null);
              }}
            >
              Appliquer ce modèle
            </button>
          ) : null
        }
      />
    </div>
  );
}
