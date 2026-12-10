import { getFiscalConfig } from "../services/fiscalConfigService";
import { getEntrepriseProfile } from "../services/entrepriseService";
import { buildPayslip } from "./payroll";
import {
  resolveBulletinTemplate,
  renderPayslipPdf,
} from "../payroll/bulletinTemplates";

/**
 * Télécharge le bulletin de paie en PDF (template du pays / override filiale).
 * @param {object} bulletin
 * @param {{ entreprise?: object }} [options]
 */
export async function downloadBulletinPaiePdf(bulletin, options = {}) {
  if (!bulletin) return;

  const fiscalConfig = getFiscalConfig();
  const template = resolveBulletinTemplate({ bulletin, fiscalConfig });
  const payslip = buildPayslip(bulletin, { variant: template.variant });
  const mention =
    bulletin.mentionsBulletin || fiscalConfig.mentions?.bulletin?.trim() || "";

  let entreprise = options.entreprise || null;
  if (!entreprise) {
    try {
      entreprise = await getEntrepriseProfile();
    } catch {
      entreprise = null;
    }
  }

  renderPayslipPdf(bulletin, payslip, template, mention, {
    entreprise,
    fiscalGeneral: fiscalConfig.general,
  });
}
