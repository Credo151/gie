import React from "react";
import { formatMoney, payslipAmount } from "../../utils/payroll";
import { employeeMeta, employerInfo, netRows } from "./payslipFields";

/**
 * Document HTML de fiche de paie : même mise en page pour tous les pays,
 * champs propres au modèle du pays.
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

  const { devise, decimales } = payslip;
  const amount = (value) => payslipAmount(value, decimales);
  const C = template.columns;
  const employer = employerInfo(bulletin, template, { entreprise, fiscalGeneral });
  const employeeAddress = bulletin.adresse || bulletin.address || "";

  return (
    <article
      className="rh-payslip-doc"
      aria-label={template.modalTitle}
      data-bulletin-template={template.id}
    >
      <header className="rh-payslip-doc__top">
        <div className="rh-payslip-doc__employer">
          <p className="rh-payslip-doc__employer-name">{employer.name}</p>
          {employer.address ? <p>{employer.address}</p> : null}
          {employer.ids.length ? (
            <p className="rh-payslip-doc__ids">
              {employer.ids.map((id) => (
                <span key={id}>{id}</span>
              ))}
            </p>
          ) : null}
        </div>
        <div className="rh-payslip-doc__title-block">
          <h3 className="rh-payslip-doc__title">{template.documentTitle}</h3>
          <p className="rh-payslip-doc__periode">{bulletin.periodeLabel}</p>
          <div className="rh-payslip-doc__employee-box">
            <p className="rh-payslip-doc__employee-name">{bulletin.fullName}</p>
            {employeeAddress ? <p>{employeeAddress}</p> : null}
          </div>
        </div>
      </header>

      <section className="rh-payslip-doc__meta">
        {employeeMeta(bulletin, template, devise).map(({ label, value }) => (
          <p key={label}>
            <strong>{label}</strong> {value}
          </p>
        ))}
      </section>

      <div className="rh-payslip-grid-wrap">
        <table className="rh-payslip-grid">
          <thead>
            <tr>
              <th rowSpan={2} className="rh-payslip-grid__label">
                {C.designation}
              </th>
              <th rowSpan={2}>{C.base}</th>
              <th rowSpan={2}>{C.rate}</th>
              <th rowSpan={2}>{C.deduction}</th>
              <th rowSpan={2}>{C.earning}</th>
              <th colSpan={2}>{C.employerShare}</th>
            </tr>
            <tr>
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
                  <td>{amount(row.retenue)}</td>
                  <td>{amount(row.gain)}</td>
                  <td>{row.tauxPatronal || ""}</td>
                  <td>{amount(row.montantPatronal)}</td>
                </tr>
              ),
            )}
            {netRows(payslip, template).map(({ label, value, tone }) => (
              <tr
                key={label}
                className={`rh-payslip-doc__net-row${tone ? ` rh-payslip-doc__net-row--${tone}` : ""}`}
              >
                <td className="rh-payslip-grid__label" colSpan={4}>
                  {label}
                </td>
                <td colSpan={3}>{formatMoney(value, devise, decimales)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rh-payslip-doc__recap-wrap">
        <table className="rh-payslip-doc__recap">
          <thead>
            <tr>
              <th />
              {template.recap.columns.map((col) => (
                <th key={col.label}>{col.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {template.recap.rows.map((label) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {template.recap.columns.map((col) => (
                  <td key={col.label}>{amount(payslip[col.field])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {template.recap.note ? (
          <p className="rh-payslip-doc__recap-note">{template.recap.note}</p>
        ) : null}
      </div>

      {mention ? <footer className="rh-payslip-doc__footer">{mention}</footer> : null}
    </article>
  );
}
