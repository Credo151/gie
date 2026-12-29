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
import { getAppearance, saveAppearance } from "../../services/appearanceService.js";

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
 * /api/settings/apparence:
 *   get:
 *     tags: [Paramètres entreprise]
 *     summary: Couleurs de la plateforme et des documents de l'entreprise
 *     description: "`null` = couleurs d'origine. Le portail employé les reçoit dans /api/employee/entreprise."
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: "{ plateforme, documents }"
 *   put:
 *     tags: [Paramètres entreprise]
 *     summary: Enregistrer les couleurs de l'entreprise
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               plateforme: { type: string, nullable: true, example: "#0f766e" }
 *               documents: { type: string, nullable: true, example: "#1e3a8a" }
 *     responses:
 *       200:
 *         description: "{ plateforme, documents }"
 *       400:
 *         description: Couleur invalide
 */
router.get("/", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await getAppearance(companyId));
});

router.put("/", requireRole(...COMPANY_STAFF_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  try {
    return res.json(await saveAppearance(companyId, req.body || {}));
  } catch (err) {
    if (!err.status) throw err;
    return res.status(err.status).json({ message: err.message });
  }
});

export default router;
