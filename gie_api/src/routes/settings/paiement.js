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
import { getPaiementConfig, savePaiementConfig } from "../../services/paiementConfigService.js";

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
 * /api/settings/paiement:
 *   get:
 *     tags: [Paramètres entreprise]
 *     summary: Configuration des paiements (modes, comptes bancaires, conditions, sécurité)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: "{ configured, config }"
 *   put:
 *     tags: [Paramètres entreprise]
 *     summary: Enregistrer la configuration des paiements
 *     description: Chaque élément de `modes`, `comptes` et `conditions` doit avoir un `id`.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: "{ configured, config }"
 *       400:
 *         description: Configuration invalide
 */
router.get("/", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await getPaiementConfig(companyId));
});

router.put("/", requireRole(...COMPANY_STAFF_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await savePaiementConfig(companyId, req.body || {}));
  } catch (err) {
    if (!err.status) throw err;
    return res.status(err.status).json({ message: err.message });
  }
});

export default router;
