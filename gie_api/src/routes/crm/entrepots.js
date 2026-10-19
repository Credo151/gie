import { Router } from "express";
import {
  authenticate,
  requireCompanyStaff,
  requireModuleAccess,
} from "../../middleware/auth.js";
import { listEntrepots } from "../../services/clientsService.js";

const router = Router();

router.use(authenticate, requireCompanyStaff);

/**
 * @openapi
 * /api/entrepots:
 *   get:
 *     tags: [CRM]
 *     summary: Référentiel des entrepôts / pays de livraison
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Liste { id, label }
 */
// openRead : tout le staff entreprise peut lire (facturation + CRM).
router.get("/", requireModuleAccess("crm", { openRead: true }), (_req, res) => {
  res.json(listEntrepots());
});

export default router;
