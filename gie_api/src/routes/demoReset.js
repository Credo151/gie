import { Router } from "express";
import crypto from "crypto";
import { config } from "../config.js";
import { assertDestructiveSeedAllowed } from "../utils/destructiveSeedGuard.js";
import { runSeed } from "../../scripts/seed.js";
import { runDemoPrepare } from "../../scripts/demo-prepare.js";

const router = Router();

function readConfiguredSecret() {
  return String(process.env.DEMO_RESET_SECRET || "").trim();
}

function extractBearer(req) {
  const auth = String(req.get("authorization") || "");
  const match = /^Bearer\s+(.+)$/i.exec(auth);
  if (match) return match[1].trim();
  return String(req.get("x-demo-reset-secret") || "").trim();
}

function secretsEqual(expected, provided) {
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * @openapi
 * /api/demo/reset:
 *   post:
 *     tags: [Démo]
 *     summary: Reseed complet de la base démo (seed + paie)
 *     description: |
 *       Disponible uniquement si `DEMO_RESET_SECRET` est défini.
 *       Réécrit les données de l'entreprise démo (id=1) : RH, CRM, factures, projets, paie.
 *       Ne jamais activer sur une vraie production.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Base démo rechargée
 *       401:
 *         description: Secret manquant ou invalide
 *       404:
 *         description: Endpoint désactivé (pas de DEMO_RESET_SECRET)
 *       500:
 *         description: Échec du seed
 */
router.post("/reset", async (req, res) => {
  if (config.isProduction) {
    return res.status(404).json({ message: "Route introuvable" });
  }

  const expected = readConfiguredSecret();
  if (!expected) {
    return res.status(404).json({ message: "Route introuvable" });
  }

  const provided = extractBearer(req);
  if (!secretsEqual(expected, provided)) {
    return res.status(401).json({ message: "Non autorisé" });
  }

  try {
    assertDestructiveSeedAllowed("POST /api/demo/reset");
    const seedStats = await runSeed({ init: false });
    await runDemoPrepare({ init: false });
    return res.json({
      status: "ok",
      message: "Base démo rechargée (seed + demo:prepare)",
      stats: seedStats,
    });
  } catch (err) {
    console.error("[demo/reset]", err);
    return res.status(500).json({
      message: "Échec du reseed démo",
      detail: err?.message || String(err),
    });
  }
});

export default router;
