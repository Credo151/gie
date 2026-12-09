import React, { useMemo } from "react";
import SurfaceModal from "../../ui/SurfaceModal";
import { downloadBulletinPaiePdf } from "../../../utils/bulletinPaiePdf";
import { IconRhPaieDownload } from "../../icons/RhPaieIcons";
import { getFiscalConfig } from "../../../services/fiscalConfigService";
import { buildPayslip } from "../../../utils/payroll";
import {
  PayslipDocument,
  resolveBulletinTemplate,
} from "../../../payroll/bulletinTemplates";

/**
 * Aperçu bulletin de paie (action œil) — rendu selon le template pays.
 */
export default function BulletinPaiePreviewModal({ open, bulletin, onClose }) {
  const fiscalConfig = useMemo(() => getFiscalConfig(), [open, bulletin?.id]);
  const template = useMemo(
    () => resolveBulletinTemplate({ bulletin, fiscalConfig }),
    [bulletin, fiscalConfig],
  );
  const payslip = useMemo(() => (bulletin ? buildPayslip(bulletin) : null), [bulletin]);

  if (!open || !bulletin || !payslip) return null;

  const mention =
    bulletin.mentionsBulletin || fiscalConfig.mentions?.bulletin?.trim() || "";

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className="rh-bulletin-preview-modal rh-bulletin-preview-modal--payslip"
      ariaLabel={template.modalTitle}
    >
      <div className="rh-payslip-modal__header">
        <h2 className="rh-payslip-modal__title">{template.modalTitle}</h2>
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
        <PayslipDocument
          bulletin={bulletin}
          payslip={payslip}
          template={template}
          mention={mention}
        />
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
