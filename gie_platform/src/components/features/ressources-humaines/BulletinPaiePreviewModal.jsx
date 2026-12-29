import React, { useEffect, useMemo, useState } from "react";
import SurfaceModal from "../../ui/SurfaceModal";
import { downloadBulletinPaiePdf } from "../../../utils/bulletinPaiePdf";
import { IconRhPaieDownload } from "../../icons/RhPaieIcons";
import { getFiscalConfig } from "../../../services/fiscalConfigService";
import { getEntrepriseProfile } from "../../../services/entrepriseService";
import { buildPayslip } from "../../../utils/payroll";
import {
  PayslipDocument,
  resolveBulletinTemplate,
} from "../../../payroll/bulletinTemplates";

/**
 * Aperçu bulletin de paie (action œil) — rendu selon le template pays.
 * @param {object} [fiscalConfigOverride]  config brouillon (ex. écran Paramètres fiscaux)
 * @param {object} [entrepriseOverride]  employeur affiché (ex. aperçu du modèle d'un autre pays)
 * @param {React.ReactNode} [notice]  message au-dessus du bulletin
 * @param {React.ReactNode} [action]  bouton supplémentaire en bas de la fenêtre
 */
export default function BulletinPaiePreviewModal({
  open,
  bulletin,
  onClose,
  fiscalConfigOverride = null,
  entrepriseOverride = null,
  notice = null,
  action = null,
}) {
  const [profile, setProfile] = useState(null);
  const entreprise = entrepriseOverride || profile;

  const fiscalConfig = useMemo(() => {
    if (fiscalConfigOverride) return fiscalConfigOverride;
    const base = getFiscalConfig();
    if (!entreprise?.fiscalGeneral) return base;
    return {
      ...base,
      general: { ...base.general, ...entreprise.fiscalGeneral },
      mentions: {
        ...base.mentions,
        ...(entreprise.mentionsBulletin ? { bulletin: entreprise.mentionsBulletin } : {}),
      },
    };
  }, [open, bulletin?.id, fiscalConfigOverride, entreprise]);
  const template = useMemo(
    () => resolveBulletinTemplate({ bulletin, fiscalConfig, entreprise }),
    [bulletin, fiscalConfig, entreprise],
  );
  const payslip = useMemo(
    () => (bulletin ? buildPayslip(bulletin, { variant: template.variant }) : null),
    [bulletin, template.variant],
  );

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    getEntrepriseProfile()
      .then((data) => {
        if (!cancelled) setProfile(data);
      })
      .catch(() => {
        if (!cancelled) setProfile(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, bulletin?.id]);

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
        {notice ? <p className="rh-payslip-modal__notice">{notice}</p> : null}
        <PayslipDocument
          bulletin={bulletin}
          payslip={payslip}
          template={template}
          mention={mention}
          entreprise={entreprise}
          fiscalGeneral={fiscalConfig.general}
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
        {action}
        <button
          type="button"
          className="rh-payslip-action rh-payslip-action--primary"
          onClick={() =>
            downloadBulletinPaiePdf(bulletin, {
              entreprise,
              fiscalConfig: fiscalConfigOverride || undefined,
            })
          }
        >
          <IconRhPaieDownload />
          <span>Télécharger</span>
        </button>
      </div>
    </SurfaceModal>
  );
}
