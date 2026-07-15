import React, { useMemo } from "react";
import SurfaceModal from "../../ui/SurfaceModal";
import { formatMontantFcfa } from "../../../services/paieService";
import { downloadBulletinPaiePdf } from "../../../utils/bulletinPaiePdf";
import { IconRhPaieDownload } from "../../icons/RhPaieIcons";

/**
 * Aperçu bulletin de paie (action œil).
 */
export default function BulletinPaiePreviewModal({ open, bulletin, onClose }) {
  if (!open || !bulletin) return null;

  const computed = useMemo(() => {
    const brut = Number(bulletin.salaireBrut) || 0;
    const retenues = Number(bulletin.retenues) || 0;
    const net = Number(bulletin.netAPayer) || Math.max(0, brut - retenues);

    // Maquette: valeurs détaillées simples pour remplir les cellules.
    const cnss = Math.round(retenues * 0.5);
    const its = retenues - cnss;

    const coutSalarialTotal = brut + Math.round(brut * 0.194);
    return { brut, retenues, net, cnss, its, coutSalarialTotal };
  }, [bulletin]);

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className="rh-bulletin-preview-modal rh-bulletin-preview-modal--payslip"
      ariaLabel="Aperçu bulletin de paie"
    >
      {/* En-tête modal */}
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

      {/* Document (scroll) */}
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
                <strong>SEXE:</strong> —
              </p>
              <p>
                <strong>SITUATION MATRIMONIALE:</strong> —
              </p>
              <p>
                <strong>NOMBRE D&apos;ENFANTS:</strong> —
              </p>
            </div>
            <div className="rh-payslip-info-col">
              <p>
                <strong>CATÉGORIE:</strong> —
              </p>
              <p>
                <strong>FONCTION:</strong> {bulletin.poste}
              </p>
              <p>
                <strong>DÉPARTEMENT:</strong> {String(bulletin.departement || "").toUpperCase()}
              </p>
              <p>
                <strong>PÉRIODE :</strong> {bulletin.periodeLabel}
              </p>
              <p>
                <strong>Date :</strong> {bulletin.datePaiement || "—"}
              </p>
            </div>
          </section>

          <section className="rh-payslip-table">
            <div className="rh-payslip-table__section-title">CHARGES SALARIALES</div>

            <div className="rh-payslip-table__row rh-payslip-table__row--group">
              <div className="rh-payslip-table__left">
                <strong>Salaire de base</strong>
              </div>
              <div className="rh-payslip-table__right">
                <strong>{formatMontantFcfa(computed.brut)}</strong>
              </div>
            </div>

            <div className="rh-payslip-table__row">
              <div className="rh-payslip-table__left">Salaire de base</div>
              <div className="rh-payslip-table__right">{formatMontantFcfa(computed.brut)}</div>
            </div>
            <div className="rh-payslip-table__row">
              <div className="rh-payslip-table__left">Primes de responsabilité</div>
              <div className="rh-payslip-table__right">—</div>
            </div>
            <div className="rh-payslip-table__row">
              <div className="rh-payslip-table__left">Primes de risques</div>
              <div className="rh-payslip-table__right">—</div>
            </div>
            <div className="rh-payslip-table__row">
              <div className="rh-payslip-table__left">Primes de logement</div>
              <div className="rh-payslip-table__right">—</div>
            </div>
            <div className="rh-payslip-table__row">
              <div className="rh-payslip-table__left">Primes de carburation</div>
              <div className="rh-payslip-table__right">—</div>
            </div>
            <div className="rh-payslip-table__row">
              <div className="rh-payslip-table__left">Autres primes 1</div>
              <div className="rh-payslip-table__right">—</div>
            </div>
            <div className="rh-payslip-table__row">
              <div className="rh-payslip-table__left">Autres primes 2</div>
              <div className="rh-payslip-table__right">—</div>
            </div>

            <div className="rh-payslip-table__row rh-payslip-table__row--group">
              <div className="rh-payslip-table__left">
                <strong>Salaire Brut</strong>
              </div>
              <div className="rh-payslip-table__right">
                <strong>{formatMontantFcfa(computed.brut)}</strong>
              </div>
            </div>

            <div className="rh-payslip-table__row">
              <div className="rh-payslip-table__left">CNSS</div>
              <div className="rh-payslip-table__right">{formatMontantFcfa(computed.cnss)}</div>
            </div>
            <div className="rh-payslip-table__row">
              <div className="rh-payslip-table__left">ITS</div>
              <div className="rh-payslip-table__right">{formatMontantFcfa(computed.its)}</div>
            </div>
            <div className="rh-payslip-table__row">
              <div className="rh-payslip-table__left">Retenue</div>
              <div className="rh-payslip-table__right">—</div>
            </div>
            <div className="rh-payslip-table__row">
              <div className="rh-payslip-table__left">Retenue 2</div>
              <div className="rh-payslip-table__right">—</div>
            </div>
            <div className="rh-payslip-table__row">
              <div className="rh-payslip-table__left">Mutuelle</div>
              <div className="rh-payslip-table__right">—</div>
            </div>
            <div className="rh-payslip-table__row">
              <div className="rh-payslip-table__left">Avances sur salaire</div>
              <div className="rh-payslip-table__right">—</div>
            </div>

            <div className="rh-payslip-table__section-title rh-payslip-table__section-title--mid">
              CHARGES PATRONALES
            </div>

            <div className="rh-payslip-table__row rh-payslip-table__row--group">
              <div className="rh-payslip-table__left">
                <strong>Salaire net à payer</strong>
              </div>
              <div className="rh-payslip-table__right">
                <strong>{formatMontantFcfa(computed.net)}</strong>
              </div>
            </div>

            <div className="rh-payslip-table__row">
              <div className="rh-payslip-table__left">Prestations familiales</div>
              <div className="rh-payslip-table__right">—</div>
            </div>
            <div className="rh-payslip-table__row">
              <div className="rh-payslip-table__left">Prime de risque</div>
              <div className="rh-payslip-table__right">—</div>
            </div>
            <div className="rh-payslip-table__row">
              <div className="rh-payslip-table__left">Cotisation retraite</div>
              <div className="rh-payslip-table__right">—</div>
            </div>
            <div className="rh-payslip-table__row">
              <div className="rh-payslip-table__left">VPS</div>
              <div className="rh-payslip-table__right">—</div>
            </div>

            <div className="rh-payslip-table__row rh-payslip-table__row--total">
              <div className="rh-payslip-table__left">
                <strong>COUT SALARIAL TOTAL</strong>
              </div>
              <div className="rh-payslip-table__right">
                <strong>{formatMontantFcfa(computed.coutSalarialTotal)}</strong>
              </div>
            </div>
          </section>

          <footer className="rh-payslip-doc__footer">
            GROUPE BIOU SA est une société anonyme au capital social 629.260.000{" "}
            <strong>RCCM</strong> : RB/COT/20 B 27900 <strong>IFU</strong> : 3202011872645{" "}
            <strong>BOÎTE POSTALE</strong> : 04 BP 1194 Cotonou <strong>TÉLÉPHONE</strong> : +229 01 50 00 00 05{" "}
            +229 01 99 12 00 00 <strong>EMAIL</strong> : contact@bci.bj <strong>SITE WEB</strong> : www.biuu.bj
          </footer>
        </article>
      </div>

      {/* Barre actions (bas) */}
      <div className="rh-payslip-modal__actions">
        <button type="button" className="rh-payslip-action rh-payslip-action--outline" onClick={onClose}>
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
