import React, { useEffect, useMemo, useState } from "react";
import { InvoiceDocument } from "../../components/invoices/InvoiceDocument";
import { PayslipDocument, getBulletinTemplateById } from "../../payroll/bulletinTemplates";
import {
  DEFAULT_APPEARANCE,
  applyAppearance,
  getSavedAppearance,
  saveAppearance,
  syncAppearance,
} from "../../services/appearanceService";
import { SUBSIDIARY_CONTEXT_EVENT } from "../../services/subsidiaryContext";
import { isHexColor, readableOnWhite } from "../../utils/color";
import { DEFAULT_DOCUMENT_COLOR, documentPreviewVars } from "../../utils/documentColors";
import { buildInvoiceDocument } from "../../utils/invoiceDocument";
import { buildPayslip } from "../../utils/payroll";
import "../../styles/rh-paie.css";
import "../../styles/parametres-fiscales.css";
import "../../styles/parametres-apparence.css";

const DEFAULT_PLATFORM_COLOR = "#557c91";

const COLORS = [
  { label: "Bleu", value: "#2563eb" },
  { label: "Turquoise", value: "#0f766e" },
  { label: "Vert", value: "#15803d" },
  { label: "Violet", value: "#6d28d9" },
  { label: "Bordeaux", value: "#9f1239" },
  { label: "Orange", value: "#c2410c" },
  { label: "Anthracite", value: "#374151" },
];

const PLATFORM_COLORS = [
  { label: "Ardoise (origine)", value: null, swatch: DEFAULT_PLATFORM_COLOR },
  { label: "Bleu marine", value: "#1e3a8a" },
  ...COLORS,
];

const DOCUMENT_COLORS = [
  { label: "Bleu marine (origine)", value: null, swatch: DEFAULT_DOCUMENT_COLOR },
  { label: "Ardoise", value: DEFAULT_PLATFORM_COLOR },
  ...COLORS,
];

const SAMPLE_BULLETIN = {
  fullName: "Exemple SALARIÉ",
  matricule: "00001",
  poste: "Comptable",
  departement: "Finances",
  periodeLabel: "Exemple",
  salaireBrut: 250000,
  retenues: 25000,
  netAPayer: 225000,
  chargesPatronales: 40000,
  coutSalarialTotal: 290000,
  fiscalSnapshot: {
    devise: "XOF",
    salaireBase: 250000,
    cotisations: [
      {
        nom: "Cotisation retraite",
        nature: "cotisation",
        type: "taux",
        base: 250000,
        partSalariale: 10,
        partPatronale: 16,
        montantSalarial: 25000,
        montantPatronal: 40000,
      },
    ],
  },
};

const SAMPLE_INVOICE = buildInvoiceDocument({
  invoice: {
    numero: "EXEMPLE-001",
    date: "2026-01-15",
    dateEcheance: "2026-02-14",
    clientName: "Client exemple",
    lignes: [
      { id: 1, nom: "Prestation de service", description: "Exemple de ligne", prixUnitaire: "150000", quantite: "1", tva: "18" },
      { id: 2, nom: "Produit", description: "Exemple de ligne", prixUnitaire: "25000", quantite: "2", tva: "18" },
    ],
    paiement: { lienPublic: "https://example.com/facture" },
  },
  entreprise: { companyName: "Votre entreprise" },
  fiscal: { general: { devise: "XOF" } },
});

function ColorPicker({ title, hint, options, value, fallback, onChange }) {
  const [text, setText] = useState(value || "");
  useEffect(() => setText(value || ""), [value]);

  const isPreset = options.some((option) => option.value === value);
  const darkened = isHexColor(value) && readableOnWhite(value) !== value;

  const handleText = (input) => {
    setText(input);
    const hex = input.trim().startsWith("#") ? input.trim() : `#${input.trim()}`;
    if (isHexColor(hex)) onChange(hex.toLowerCase());
  };

  return (
    <section className="ap-card">
      <h3 className="ap-card__title">{title}</h3>
      <p className="ap-card__hint">{hint}</p>
      <div className="ap-swatches" role="group" aria-label={title}>
        {options.map((option) => (
          <button
            key={option.label}
            type="button"
            className={`ap-swatch${option.value === value ? " is-active" : ""}`}
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
          >
            <span className="ap-swatch__color" style={{ background: option.swatch || option.value }} />
            <span>{option.label}</span>
          </button>
        ))}
      </div>
      <div className={`ap-free${value && !isPreset ? " is-active" : ""}`}>
        <span>Couleur libre</span>
        <input
          type="color"
          value={value || fallback}
          aria-label={`${title} : couleur libre`}
          onChange={(e) => onChange(e.target.value)}
        />
        <input
          type="text"
          value={text}
          placeholder={fallback}
          maxLength={7}
          spellCheck={false}
          aria-label={`${title} : code couleur`}
          onChange={(e) => handleText(e.target.value)}
          onBlur={() => setText(value || "")}
        />
      </div>
      {darkened ? (
        <p className="ap-card__hint">
          Couleur claire : elle est légèrement assombrie pour que les textes restent lisibles.
        </p>
      ) : null}
    </section>
  );
}

/** Paramètres › Apparence : couleurs de la plateforme et des documents de l'entreprise. */
export default function Apparence() {
  const [saved, setSaved] = useState(getSavedAppearance);
  const [draft, setDraft] = useState(saved);
  const [status, setStatus] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      syncAppearance()
        .then((appearance) => {
          if (cancelled) return;
          setSaved(appearance);
          setDraft(appearance);
        })
        .catch((err) => {
          if (!cancelled) setStatus({ type: "error", message: err.message });
        });
    load();
    window.addEventListener(SUBSIDIARY_CONTEXT_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(SUBSIDIARY_CONTEXT_EVENT, load);
      applyAppearance(getSavedAppearance());
    };
  }, []);

  useEffect(() => {
    applyAppearance(draft);
  }, [draft]);

  const template = getBulletinTemplateById();
  const payslip = useMemo(() => buildPayslip(SAMPLE_BULLETIN, { variant: template.variant }), [template]);

  const dirty = draft.plateforme !== saved.plateforme || draft.documents !== saved.documents;
  const isDefault = !draft.plateforme && !draft.documents;
  const change = (patch) => {
    setStatus(null);
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleSave = async () => {
    setStatus({ type: "saving", message: "Enregistrement…" });
    try {
      const next = await saveAppearance(draft);
      setSaved(next);
      setDraft(next);
      setStatus({ type: "saved", message: "Apparence enregistrée pour tous les utilisateurs de l'entreprise." });
    } catch (err) {
      setStatus({ type: "error", message: err.message });
    }
  };

  return (
    <div className="ap-page">
      {status ? (
        <p className={`fiscal-save-status fiscal-save-status--${status.type}`} role="status">
          {status.message}
        </p>
      ) : null}

      <div className="ap-grid">
        <div className="ap-settings">
          <ColorPicker
            title="Couleur de la plateforme"
            hint="Menu, boutons et accents. Le changement s'affiche tout de suite sur cette page."
            options={PLATFORM_COLORS}
            value={draft.plateforme}
            fallback={DEFAULT_PLATFORM_COLOR}
            onChange={(plateforme) => change({ plateforme })}
          />
          <ColorPicker
            title="Couleur des documents"
            hint="Bulletins de paie et bandeau des factures, à l'écran et en PDF."
            options={DOCUMENT_COLORS}
            value={draft.documents}
            fallback={DEFAULT_DOCUMENT_COLOR}
            onChange={(documents) => change({ documents })}
          />
          <div className="ap-actions">
            <button
              type="button"
              className="btn-outline"
              onClick={() => change(DEFAULT_APPEARANCE)}
              disabled={isDefault}
            >
              Réinitialiser
            </button>
            <button type="button" className="btn-outline" onClick={() => change(saved)} disabled={!dirty}>
              Annuler
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={handleSave}
              disabled={!dirty || status?.type === "saving"}
            >
              Enregistrer
            </button>
          </div>
        </div>

        <section className="ap-card ap-preview" aria-label="Aperçu des documents">
          <h3 className="ap-card__title">Aperçu des documents</h3>
          <div className="ap-preview__docs" style={documentPreviewVars(draft.documents)}>
            <PayslipDocument
              bulletin={SAMPLE_BULLETIN}
              payslip={payslip}
              template={template}
              entreprise={{ companyName: "Votre entreprise" }}
            />
            <InvoiceDocument doc={SAMPLE_INVOICE} />
          </div>
        </section>
      </div>
    </div>
  );
}
