import { getFiscalConfig } from "../services/fiscalConfigService";
import { buildPayslip } from "./payroll";
import {
  resolveBulletinTemplate,
  renderPayslipPdf,
} from "../payroll/bulletinTemplates";

/**
 * Télécharge le bulletin de paie en PDF (template du pays / override filiale).
 * @param {object} bulletin
 */
export function downloadBulletinPaiePdf(bulletin) {
  if (!bulletin) return;

  const fiscalConfig = getFiscalConfig();
  const template = resolveBulletinTemplate({ bulletin, fiscalConfig });
  const payslip = buildPayslip(bulletin);
  const mention =
    bulletin.mentionsBulletin || fiscalConfig.mentions?.bulletin?.trim() || "";

  renderPayslipPdf(bulletin, payslip, template, mention);
}
