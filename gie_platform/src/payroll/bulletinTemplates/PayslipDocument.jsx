import React from "react";
import { currencyLabel, formatMoney, payslipAmount } from "../../utils/payroll";
import FrPayslipDocument from "./FrPayslipDocument";

/**
 * Document HTML de fiche de paie — rendu selon le template pays.
 */
export default function PayslipDocument({
  bulletin,
  payslip,
  template,
  mention = "",
  entreprise = null,
  fiscalGeneral = null,
}) {
  if (!bulletin || !payslip || !template) return null;

  if (template.variant === "fr") {
    return (
      <FrPayslipDocument
        bulletin={bulletin}
        payslip={payslip}
        template={template}
        mention={mention}
        entreprise={entreprise}
        fiscalGeneral={fiscalGeneral}
      />
    );
  }

  const { devise, decimales } = payslip;
  const amount = (value) => payslipAmount(value, decimales);
  const money = (value) => formatMoney(value, devise, decimales);
  const L = template.labels;
  const C = template.columns;
  const S = template.summary;

  return (
    <article
      className={`rh-payslip-doc rh-payslip-doc--${template.variant}`}
      aria-label={template.modalTitle}
      data-bulletin-template={template.id}
    >
      <header className="rh-payslip-doc__banner">
        <h3 className="rh-payslip-doc__banner-title">{template.documentTitle}</h3>
      </header>

      <section className="rh-payslip-doc__infos">
        <div className="rh-payslip-info-col">
          <p>
            <strong>{L.employee}:</strong> {bulletin.fullName}
          </p>
          <p>
            <strong>{L.matricule}:</strong> {bulletin.matricule}
          </p>
          <p>
            <strong>{L.poste}:</strong> {bulletin.poste || "—"}
          </p>
          <p>
            <strong>{L.departement}:</strong>{" "}
            {String(bulletin.departement || "—").toUpperCase()}
          </p>
        </div>
        <div className="rh-payslip-info-col">
          <p>
            <strong>{L.periode} :</strong> {bulletin.periodeLabel}
            {bulletin.periodeRange ? ` (du ${bulletin.periodeRange})` : ""}
          </p>
          <p>
            <strong>{L.paymentDate} :</strong> {bulletin.datePaiement || "—"}
          </p>
          <p>
            <strong>{L.currency} :</strong> {currencyLabel(devise)}
          </p>
        </div>
      </section>

      <div className="rh-payslip-grid-wrap">
        <table className="rh-payslip-grid">
          <thead>
            <tr>
              <th rowSpan={2} className="rh-payslip-grid__label">
                {C.designation}
              </th>
              <th rowSpan={2}>{C.base}</th>
              <th colSpan={3}>{C.employeeShare}</th>
              <th colSpan={2}>{C.employerShare}</th>
            </tr>
            <tr>
              <th>{C.rate}</th>
              <th>{C.earning}</th>
              <th>{C.deduction}</th>
              <th>{C.rate}</th>
              <th>{C.amount}</th>
            </tr>
          </thead>
          <tbody>
            {payslip.rows.map((row) =>
              row.kind === "group" ? (
                <tr key={row.key} className="rh-payslip-grid__group">
                  <td colSpan={7}>{row.label}</td>
                </tr>
              ) : (
                <tr key={row.key} className={`rh-payslip-grid__${row.kind}`}>
                  <td className="rh-payslip-grid__label">{row.label}</td>
                  <td>{amount(row.base)}</td>
                  <td>{row.taux || ""}</td>
                  <td>{amount(row.gain)}</td>
                  <td>{amount(row.retenue)}</td>
                  <td>{row.tauxPatronal || ""}</td>
                  <td>{amount(row.montantPatronal)}</td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>

      <section className="rh-payslip-summary">
        <div className="rh-payslip-summary__item rh-payslip-summary__item--net">
          <span>{S.net}</span>
          <strong>{money(payslip.net)}</strong>
        </div>
        <div className="rh-payslip-summary__item">
          <span>{S.employerCharges}</span>
          <strong>{money(payslip.chargesPatronales)}</strong>
        </div>
        <div className="rh-payslip-summary__item">
          <span>{S.totalCost}</span>
          <strong>{money(payslip.coutSalarialTotal)}</strong>
        </div>
      </section>

      {mention ? <footer className="rh-payslip-doc__footer">{mention}</footer> : null}
    </article>
  );
}
