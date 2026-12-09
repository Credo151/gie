/**
 * Ingest Quitus → GIE : crée une demande « En examen » pour le SA GIE.
 * Auth : header X-Gie-Quitus-Ingest-Secret = QUITUS_INGEST_SECRET.
 */

import { Router } from "express";
import { config } from "../../config.js";
import { createApplicationFromQuitus } from "../../services/applicationsService.js";
import { archiveCompaniesByQuitusIds } from "../../services/companiesService.js";

const router = Router();
const HEADER = "x-gie-quitus-ingest-secret";

function requireIngestSecret(req, res, next) {
  const expected = config.quitusIngestSecret;
  if (!expected) {
    return res.status(503).json({
      message: "Ingest Quitus désactivé (QUITUS_INGEST_SECRET manquant)",
    });
  }
  const provided = String(req.get(HEADER) || "").trim();
  if (!provided || provided !== expected) {
    return res.status(401).json({ message: "Secret ingest invalide" });
  }
  return next();
}

/**
 * @openapi
 * /api/internal/quitus/applications:
 *   post:
 *     tags: [Interne]
 *     summary: Créer une demande GIE depuis une approbation Quitus
 *     parameters:
 *       - in: header
 *         name: X-Gie-Quitus-Ingest-Secret
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [quitusSocieteId, companyName, contactEmail, contactName]
 *     responses:
 *       201:
 *         description: Demande créée
 *       200:
 *         description: Demande déjà connue (idempotent)
 */
router.post("/applications", requireIngestSecret, async (req, res) => {
  try {
    const result = await createApplicationFromQuitus(req.body || {}, {
      actorName: "Quitus",
      ipAddress: req.ip,
    });
    return res.status(result.created ? 201 : 200).json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * Soft-delete / suspension miroir quand une société est archivée ou
 * supprimée côté Quitus.
 */
router.post("/companies/archive", requireIngestSecret, async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.quitusSocieteIds)
      ? req.body.quitusSocieteIds
      : [req.body?.quitusSocieteId].filter(Boolean);
    const result = await archiveCompaniesByQuitusIds(ids, {
      reason: String(req.body?.reason || "archived_on_quitus"),
      actorName: "Quitus",
      ipAddress: req.ip,
    });
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
