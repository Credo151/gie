import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import { getKppaySettings } from "../../services/adminPlatformService.js";

const router = Router();

/**
 * @openapi
 * /api/paiement/kppay:
 *   get:
 *     tags: [Paiements]
 *     summary: Passerelle KPPAY (lecture)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Configuration KPPAY de la plateforme
 */
router.get("/", authenticate, async (_req, res) => {
  return res.json(await getKppaySettings());
});

export default router;
