import { Router } from "express";
import { listPublishedPricingPlans } from "../../services/pricingPlansService.js";

const router = Router();

/**
 * @openapi
 * /api/public/pricing-plans:
 *   get:
 *     tags: [Inscription]
 *     summary: Offres publiées (page des tarifs)
 *     responses:
 *       200:
 *         description: Offres publiées, dans l'ordre choisi par le super-admin
 */
router.get("/", async (_req, res) => {
  try {
    return res.json(await listPublishedPricingPlans());
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
