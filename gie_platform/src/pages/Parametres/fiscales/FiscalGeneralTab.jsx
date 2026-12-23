import React from "react";
import {
  getDefaultBulletinTemplateIdForPays,
  getBulletinTemplateById,
} from "../../../payroll/bulletinTemplates";

const ARRONDI_LABELS = {
  entier: "Entier (sans décimale)",
  "2decimales": "2 décimales",
};

function ReadOnlyField({ label, value, full = false }) {
  return (
    <label className={`pf-field${full ? " pf-field--full" : ""}`}>
      <span>{label}</span>
      <input value={value || "—"} readOnly tabIndex={-1} aria-readonly="true" />
    </label>
  );
}

/**
 * Paramètres fiscaux généraux, fixés à la création de l'entreprise :
 * consultables ici, corrigés uniquement par le super-admin.
 */
export default function FiscalGeneralTab({ value = {} }) {
  const defaultTemplate = getBulletinTemplateById(
    getDefaultBulletinTemplateIdForPays(value.pays),
  );
  const effectiveTemplate = value.bulletinTemplateId
    ? getBulletinTemplateById(value.bulletinTemplateId)
    : defaultTemplate;
  const arrondiNet = Number(value.arrondiNet) || 0;

  return (
    <div className="pf-form">
      <p className="pf-locked-notice" role="note">
        Ces informations ont été définies à la création de l'entreprise et ne sont
        pas modifiables ici. Pour toute correction, contactez l'administrateur GIE.
      </p>
      <div className="pf-form-grid">
        <ReadOnlyField label="Pays" value={value.pays} />
        <ReadOnlyField label="Devise" value={value.devise} />
        <ReadOnlyField
          label="Arrondi des montants"
          value={ARRONDI_LABELS[value.arrondi] || ARRONDI_LABELS.entier}
        />
        <ReadOnlyField
          label="Arrondi du net à payer (bulletins)"
          value={arrondiNet ? `Au multiple de ${arrondiNet} le plus proche` : "Aucun"}
        />
        <ReadOnlyField label="N° fiscal / identification" value={value.numeroFiscal} />
        <ReadOnlyField label="Code NAF / APE" value={value.codeNaf} />
        <ReadOnlyField label="N° URSSAF / MSA" value={value.urssaf} />
        <label className="pf-field pf-field--full">
          <span>Modèle de fiche de paie</span>
          <input
            value={effectiveTemplate?.label || "—"}
            readOnly
            tabIndex={-1}
            aria-readonly="true"
          />
          {effectiveTemplate?.description ? (
            <small className="pf-field-hint">{effectiveTemplate.description}</small>
          ) : null}
        </label>
      </div>
    </div>
  );
}
