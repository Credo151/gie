import { Router } from "express";
import { authenticate, requireEmployee } from "../../middleware/auth.js";
import { getCompanySettings } from "../../services/companySettingsService.js";
import { getFiscalSettings } from "../../services/fiscalConfigService.js";
import { getAppearance } from "../../services/appearanceService.js";
import { resolveEmployeeCompanyId } from "./context.js";

const router = Router();

router.use(authenticate, requireEmployee);

/**
 * @openapi
 * /api/employee/entreprise:
 *   get:
 *     tags: [Profil]
 *     summary: Informations employeur de mon entreprise ou filiale
 *     description: Coordonnées publiques, logo, couleurs et mentions de bulletin de l'entité à laquelle l'employé est rattaché.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Profil employeur (sans documents internes)
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         description: Accès réservé au portail employé
 */
router.get("/", async (req, res) => {
  const companyId = await resolveEmployeeCompanyId(req, res);
  if (companyId == null) return undefined;

  const [settings, fiscalData, apparence] = await Promise.all([
    getCompanySettings(companyId),
    getFiscalSettings(companyId),
    getAppearance(companyId),
  ]);
  const general = fiscalData?.config?.general || {};
  const mentions = fiscalData?.config?.mentions || {};

  return res.json({
    companyId: settings.companyId ?? companyId,
    companyName: settings.companyName || "",
    companyType: settings.companyType || "standalone",
    parentId: settings.parentId ?? null,
    parentCompanyName: settings.parentCompanyName || "",
    groupe: settings.groupe || "",
    filiale: settings.filiale || "",
    country: settings.country || "",
    city: settings.city || "",
    address: settings.address || "",
    phone: settings.phone || "",
    email: settings.email || "",
    logoUrl: settings.logoUrl || null,
    siret: general.numeroFiscal || settings.taxId || "",
    codeNaf: general.codeNaf || "",
    urssaf: general.urssaf || "",
    fiscalGeneral: general,
    mentionsBulletin: mentions.bulletin || "",
    apparence,
  });
});

export default router;
