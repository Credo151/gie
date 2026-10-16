import React, { useMemo } from "react";
import SurfaceModal from "../../ui/SurfaceModal";
import { downloadBulletinPaiePdf } from "../../../utils/bulletinPaiePdf";
import { IconRhPaieDownload } from "../../icons/RhPaieIcons";
import { getFiscalConfig } from "../../../services/fiscalConfigService";
import { buildPayslip, currencyLabel, formatMoney, payslipAmount } from "../../../utils/payroll";

/**
 * Aperçu bulletin de paie (action œil).
 */
export default function BulletinPaiePreviewModal({ open, bulletin, onClose }) {
  const payslip = useMemo(() => (bulletin ? buildPayslip(bulletin) : null), [bulletin]);

  if (!open || !bulletin || !payslip) return null;

  const { devise, decimales } = payslip;
  const amount = (value) => payslipAmount(value, decimales);
  const money = (value) => formatMoney(value, devise, decimales);
  const mention = bulletin.mentionsBulletin || getFiscalConfig().mentions?.bulletin?.trim() || "";

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className="rh-bulletin-preview-modal rh-bulletin-preview-modal--payslip"
      ariaLabel="Aperçu bulletin de paie"
    >
      <div className="rh-payslip-modal__header">
        <h2 className="rh-payslip-modal__title">Fiche de Paie</h2>
        <button
          type="button"
          className="rh-payslip-modal__close"
          onClick={onClose}
          aria-label="Fermer"
        >
          ✕
        </button>
      </div>

      <div className="rh-payslip-modal__body">
        <article className="rh-payslip-doc" aria-label="Fiche de paie">
          <header className="rh-payslip-doc__banner">
            <h3 className="rh-payslip-doc__banner-title">FICHE DE PAIE</h3>
          </header>

          <section className="rh-payslip-doc__infos">
            <div className="rh-payslip-info-col">
              <p>
                <strong>EMPLOYÉ:</strong> {bulletin.fullName}
              </p>
              <p>
                <strong>N° MATRICULE:</strong> {bulletin.matricule}
              </p>
              <p>
                <strong>FONCTION:</strong> {bulletin.poste || "—"}
              </p>
              <p>
                <strong>DÉPARTEMENT:</strong>{" "}
                {String(bulletin.departement || "—").toUpperCase()}
              </p>
            </div>
            <div className="rh-payslip-info-col">
              <p>
                <strong>PÉRIODE :</strong> {bulletin.periodeLabel}
                {bulletin.periodeRange ? ` (du ${bulletin.periodeRange})` : ""}
              </p>
              <p>
                <strong>DATE DE PAIEMENT :</strong> {bulletin.datePaiement || "—"}
              </p>
              <p>
                <strong>MONNAIE :</strong> {currencyLabel(devise)}
              </p>
            </div>
          </section>

          <div className="rh-payslip-grid-wrap">
            <table className="rh-payslip-grid">
              <thead>
                <tr>
                  <th rowSpan={2} className="rh-payslip-grid__label">
                    Désignation
                  </th>
                  <th rowSpan={2}>Base</th>
                  <th colSpan={3}>Part salarié</th>
                  <th colSpan={2}>Part employeur</th>
                </tr>
                <tr>
                  <th>Taux</th>
                  <th>Gain</th>
                  <th>Retenue</th>
                  <th>Taux</th>
                  <th>Montant</th>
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
              <span>Net à payer</span>
              <strong>{money(payslip.net)}</strong>
            </div>
            <div className="rh-payslip-summary__item">
              <span>Charges patronales</span>
              <strong>{money(payslip.chargesPatronales)}</strong>
            </div>
            <div className="rh-payslip-summary__item">
              <span>Coût total employeur</span>
              <strong>{money(payslip.coutSalarialTotal)}</strong>
            </div>
          </section>

          {mention ? <footer className="rh-payslip-doc__footer">{mention}</footer> : null}
        </article>
      </div>

      <div className="rh-payslip-modal__actions">
        <button
          type="button"
          className="rh-payslip-action rh-payslip-action--outline"
          onClick={onClose}
        >
          Fermer
        </button>
        <button
          type="button"
          className="rh-payslip-action rh-payslip-action--primary"
          onClick={() => downloadBulletinPaiePdf(bulletin)}
        >
          <IconRhPaieDownload />
          <span>Télécharger</span>
        </button>
      </div>
    </SurfaceModal>
  );
}
