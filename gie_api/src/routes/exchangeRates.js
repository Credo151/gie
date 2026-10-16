import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { getEurExchangeRates } from "../services/exchangeRatesService.js";

const router = Router();

/**
 * @openapi
 * /api/exchange-rates:
 *   get:
 *     tags: [Taux de change]
 *     summary: Taux de change du jour (base EUR)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: "{ base: 'EUR', rates: { XOF: 655.957, USD: 1.13, … }, updatedAt, source, stale }"
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/", authenticate, async (_req, res) => {
  res.json(await getEurExchangeRates());
});

export default router;
