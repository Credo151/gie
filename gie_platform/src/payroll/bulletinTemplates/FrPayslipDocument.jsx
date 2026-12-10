import React from "react";
import { currencyLabel, formatMoney, payslipAmount } from "../../utils/payroll";

/**
 * Bulletin de paie simplifié France — présentation type Cerfa / bulletin légal.
 */
export default function FrPayslipDocument({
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
  const money = (value) => formatMoney(value, devise, decimales);
  const L = template.labels;
  const C = template.columns;

  const companyName = entreprise?.companyName || bulletin.companyName || "—";
  const companyAddress = [entreprise?.address, entreprise?.city, entreprise?.country]
    .filter(Boolean)
    .join(", ");
  const siret = fiscalGeneral?.numeroFiscal || entreprise?.siret || "";
  const codeNaf = fiscalGeneral?.codeNaf || entreprise?.codeNaf || "";
  const urssaf = fiscalGeneral?.urssaf || entreprise?.urssaf || "";

  const employeeAddress = bulletin.adresse || bulletin.address || "";

  return (
    <article
      className="rh-payslip-doc rh-payslip-doc--fr rh-payslip-doc--fr-simple"
      aria-label={template.modalTitle}
      data-bulletin-template={template.id}
    >
      <header className="rh-payslip-fr__top">
        <div className="rh-payslip-fr__employer">
          <p className="rh-payslip-fr__employer-name">{companyName}</p>
          {companyAddress ? <p>{companyAddress}</p> : null}
          <p className="rh-payslip-fr__ids">
            {siret ? (
              <>
                <span>Siret : {siret}</span>
                {"  "}
              </>
            ) : null}
            {codeNaf ? (
              <>
                <span>Code Naf : {codeNaf}</span>
                {"  "}
              </>
            ) : null}
            {urssaf ? <span>Urssaf/Msa : {urssaf}</span> : null}
          </p>
        </div>
        <div className="rh-payslip-fr__title-block">
          <h3 className="rh-payslip-fr__title">{template.documentTitle}</h3>
          <p className="rh-payslip-fr__periode">{bulletin.periodeLabel}</p>
          <div className="rh-payslip-fr__employee-box">
            <p className="rh-payslip-fr__employee-name">{bulletin.fullName}</p>
            {employeeAddress ? <p>{employeeAddress}</p> : null}
          </div>
        </div>
      </header>

      <section className="rh-payslip-fr__meta">
        <p>
          <strong>{L.matricule}</strong> {bulletin.matricule || "—"}
        </p>
        <p>
          <strong>N° SS</strong> {bulletin.numeroSs || bulletin.nir || "—"}
        </p>
        <p>
          <strong>{L.poste}</strong> {bulletin.poste || "—"}
        </p>
        <p>
          <strong>{L.periode}</strong> {bulletin.periodeLabel}
          {bulletin.periodeRange ? ` (du ${bulletin.periodeRange})` : ""}
        </p>
        <p>
          <strong>{L.paymentDate}</strong> {bulletin.datePaiement || "—"}
        </p>
        <p>
          <strong>{L.currency}</strong> {currencyLabel(devise)}
        </p>
      </section>

      <div className="rh-payslip-grid-wrap rh-payslip-grid-wrap--fr">
        <table className="rh-payslip-grid rh-payslip-grid--fr">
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
            <tr className="rh-payslip-fr__net-row">
              <td className="rh-payslip-grid__label" colSpan={4}>
                Montant net social
              </td>
              <td colSpan={3}>{money(payslip.montantNetSocial)}</td>
            </tr>
            <tr className="rh-payslip-fr__net-row rh-payslip-fr__net-row--strong">
              <td className="rh-payslip-grid__label" colSpan={4}>
                Net à payer avant impôt sur le revenu
              </td>
              <td colSpan={3}>{money(payslip.netAvantImpot)}</td>
            </tr>
            <tr className="rh-payslip-fr__net-row">
              <td className="rh-payslip-grid__label" colSpan={4}>
                Impôt sur le revenu prélevé à la source — montant net
                {payslip.impotIr ? "" : " — Taux non personnalisé"}
              </td>
              <td colSpan={3}>{money(payslip.impotIr)}</td>
            </tr>
            <tr className="rh-payslip-fr__net-row rh-payslip-fr__net-row--paye">
              <td className="rh-payslip-grid__label" colSpan={4}>
                Net payé
              </td>
              <td colSpan={3}>{money(payslip.netPaye)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="rh-payslip-fr__cumul-wrap">
        <table className="rh-payslip-fr__cumul">
          <thead>
            <tr>
              <th />
              <th>Heures</th>
              <th>Brut</th>
              <th>Net imposable</th>
              <th>Ch. patronales</th>
              <th>Coût Global</th>
              <th>Total versé</th>
              <th>Allègements</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Mensuel</th>
              <td>{amount(payslip.heures)}</td>
              <td>{amount(payslip.brut)}</td>
              <td>{amount(payslip.netImposable ?? payslip.netAvantImpot)}</td>
              <td>{amount(payslip.chargesPatronales)}</td>
              <td>{amount(payslip.coutSalarialTotal)}</td>
              <td>{amount(payslip.coutSalarialTotal)}</td>
              <td>{amount(payslip.allegements)}</td>
            </tr>
            <tr>
              <th scope="row">Annuel</th>
              <td>{amount(payslip.heures)}</td>
              <td>{amount(payslip.brut)}</td>
              <td>{amount(payslip.netImposable ?? payslip.netAvantImpot)}</td>
              <td>{amount(payslip.chargesPatronales)}</td>
              <td>{amount(payslip.coutSalarialTotal)}</td>
              <td>{amount(payslip.coutSalarialTotal)}</td>
              <td>{amount(payslip.allegements)}</td>
            </tr>
          </tbody>
        </table>
        <p className="rh-payslip-fr__cumul-note">
          Cumuls annuels = période courante tant que l&apos;historique YTD n&apos;est pas
          calculé. PAS non personnalisé tant que le taux n&apos;est pas renseigné.
        </p>
      </div>

      {mention ? <footer className="rh-payslip-doc__footer">{mention}</footer> : null}
    </article>
  );
}
