import { Router } from "express";
import {
  authenticate,
  requireCompanyStaff,
  requireModuleAccess,
  requireRole,
} from "../../middleware/auth.js";
import { COMPANY_STAFF_ROLES } from "../../constants/roles.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import { getFiscalSettings, saveFiscalSettings } from "../../services/fiscalConfigService.js";
import { recalculateBulletins } from "../../services/paieService.js";

const router = Router();

router.use(authenticate, requireCompanyStaff, requireModuleAccess("parametres", { openRead: true }));

async function getCompanyId(req, res) {
  try {
    const companyId = await requireResolvedCompanyId(req);
    await assertCompanyActive(companyId);
    return companyId;
  } catch (err) {
    res.status(err.status || 400).json({ message: err.message });
    return null;
  }
}

/**
 * @openapi
 * /api/settings/fiscal:
 *   get:
 *     tags: [Paramètres entreprise]
 *     summary: Configuration fiscale (général, taxes, cotisations de paie, mentions)
 *     description: |
 *       Sans configuration enregistrée (`configured: false`), renvoie le modèle du pays
 *       de l'entreprise s'il existe. `presets` liste les modèles par pays disponibles,
 *       `companyPreset` nomme celui du pays de l'entreprise (null si aucun).
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: "{ configured, country, companyPreset, config, presets }"
 *   put:
 *     tags: [Paramètres entreprise]
 *     summary: Enregistrer la configuration fiscale
 *     description: |
 *       Cotisation `taux` : partSalariale / partPatronale en %. Cotisation `bareme` :
 *       tranches [{ jusqua, taux }] (dernière tranche jusqua = null), assiette `brut`
 *       ou `brut_moins_cotisations`. Conditions facultatives : `brutMin` / `brutMax`,
 *       `abattementMax`, `exonerationJusqua` (barème). Les bulletins « En attente » sont recalculés.
 *       La section `general` est ignorée : elle est fixée à la création de l'entreprise
 *       et seul le super-admin peut la corriger.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: "{ configured, country, companyPreset, config, presets, bulletinsRecalcules }"
 *       400:
 *         description: Configuration invalide
 */
router.get("/", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await getFiscalSettings(companyId));
});

router.put("/", requireRole(...COMPANY_STAFF_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  try {
    const settings = await saveFiscalSettings(companyId, req.body || {}, { keepGeneral: true });
    const bulletinsRecalcules = await recalculateBulletins(companyId);
    return res.json({ ...settings, bulletinsRecalcules });
  } catch (err) {
    if (!err.status) throw err;
    return res.status(err.status).json({ message: err.message });
  }
});

export default router;
