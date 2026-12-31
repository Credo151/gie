import { currencyLabel } from "../../utils/payroll";
import { countryDisplayLabel } from "../../utils/countryFlag";

/**
 * Contenu du bulletin hors tableau des rubriques, commun à l'aperçu et au PDF.
 * Les libellés viennent du modèle du pays (definitions.js).
 */

export function employerInfo(bulletin, template, { entreprise, fiscalGeneral } = {}) {
  const fallback = { numeroFiscal: entreprise?.siret, codeNaf: entreprise?.codeNaf, urssaf: entreprise?.urssaf };
  return {
    name: entreprise?.companyName || bulletin.companyName || "—",
    address: [
      entreprise?.address,
      entreprise?.city,
      countryDisplayLabel(entreprise?.country) || entreprise?.country,
    ]
      .filter(Boolean)
      .join(", "),
    ids: template.employerIds.flatMap(({ key, label }) => {
      const value = fiscalGeneral?.[key] || fallback[key];
      return value ? [`${label} : ${value}`] : [];
    }),
  };
}

export function employeeMeta(bulletin, template, devise) {
  const L = template.labels;
  const periode = `${bulletin.periodeLabel || "—"}${bulletin.periodeRange ? ` (du ${bulletin.periodeRange})` : ""}`;
  return [
    [L.matricule, bulletin.matricule],
    ...(L.socialNumber ? [[L.socialNumber, bulletin.numeroSs || bulletin.nir]] : []),
    [L.poste, bulletin.poste],
    [L.departement, bulletin.departement],
    [L.periode, periode],
    [L.paymentDate, bulletin.datePaiement],
    [L.currency, currencyLabel(devise)],
  ].map(([label, value]) => ({ label, value: value || "—" }));
}

export function netRows(payslip, template) {
  return template.netRows.map(({ field, label, emptySuffix = "", tone }) => ({
    label: payslip[field] ? label : `${label}${emptySuffix}`,
    value: payslip[field],
    tone,
  }));
}
