import { Router } from "express";
import {
  authenticate,
  requireCompanyStaff,
  requireModuleAccess,
} from "../../middleware/auth.js";
import { listEntrepots } from "../../services/clientsService.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";

const router = Router();

router.use(authenticate, requireCompanyStaff);

/**
 * @openapi
 * /api/entrepots:
 *   get:
 *     tags: [CRM]
 *     summary: Entrepôts actifs de l'entreprise (saisis dans Gestion produits)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Liste { id, label } — vide si aucun entrepôt n'est renseigné
 */
// openRead : tout le staff entreprise peut lire (facturation + CRM).
router.get("/", requireModuleAccess("crm", { openRead: true }), async (req, res) => {
  try {
    const companyId = await requireResolvedCompanyId(req);
    await assertCompanyActive(companyId);
    return res.json(await listEntrepots(companyId));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
