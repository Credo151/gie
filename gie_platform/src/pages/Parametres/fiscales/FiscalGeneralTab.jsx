import React from "react";
import {
  getBulletinTemplateById,
  resolveBulletinTemplateId,
} from "../../../payroll/bulletinTemplates";
import { countryDisplayLabel } from "../../../utils/countryFlag";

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
  const template = getBulletinTemplateById(resolveBulletinTemplateId(value));
  const arrondiNet = Number(value.arrondiNet) || 0;

  return (
    <div className="pf-form">
      <p className="pf-locked-notice" role="note">
        Ces informations ont été définies à la création de l'entreprise et ne sont
        pas modifiables ici. Pour toute correction, contactez l'administrateur GIE.
      </p>
      <div className="pf-form-grid">
        <ReadOnlyField label="Pays" value={countryDisplayLabel(value.pays) || value.pays} />
        <ReadOnlyField label="Devise" value={value.devise} />
        <ReadOnlyField
          label="Arrondi des montants"
          value={ARRONDI_LABELS[value.arrondi] || ARRONDI_LABELS.entier}
        />
        <ReadOnlyField
          label="Arrondi du net à payer (bulletins)"
          value={arrondiNet ? `Au multiple de ${arrondiNet} le plus proche` : "Aucun"}
        />
        {template.employerIds.map(({ key, label }) => (
          <ReadOnlyField key={key} label={label} value={value[key]} />
        ))}
        <label className="pf-field pf-field--full">
          <span>Modèle de fiche de paie</span>
          <input
            value={template.label}
            readOnly
            tabIndex={-1}
            aria-readonly="true"
          />
          <small className="pf-field-hint">{template.description}</small>
        </label>
      </div>
    </div>
  );
}
