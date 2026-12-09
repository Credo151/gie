import { Router } from "express";
import {
  authenticate,
  requirePlatformStaff,
  requireSuperAdmin,
} from "../../middleware/auth.js";
import {
  approveApplication,
  getApplicationById,
  listApplications,
  rejectApplication,
  syncApplicationsFromQuitus,
} from "../../services/applicationsService.js";
import { auditFromRequest } from "../../utils/requestMeta.js";

const router = Router();

router.use(authenticate, requirePlatformStaff);

/**
 * @openapi
 * /api/admin/applications:
 *   get:
 *     tags: [Demandes]
 *     summary: Liste des dossiers d'inscription / démo
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [pending, approved, rejected] }
 *       - in: query
 *         name: source
 *         schema: { type: string, enum: [registration, demo] }
 *     responses:
 *       200:
 *         description: Demandes d'entreprises
 */
router.get("/", async (req, res) => {
  return res.json(
    await listApplications({
      status: req.query.status || undefined,
      source: req.query.source || undefined,
    }),
  );
});

/**
 * Rattrapage : importe les dossiers Quitus déjà actifs GIE dans la file Demandes.
 */
router.post("/sync-from-quitus", requireSuperAdmin, async (req, res) => {
  try {
    const result = await syncApplicationsFromQuitus(await auditFromRequest(req));
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/admin/applications/{id}:
 *   get:
 *     tags: [Demandes]
 *     summary: Détail d'un dossier
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Dossier
 *       404:
 *         description: Introuvable
 */
router.get("/:id", async (req, res) => {
  const application = await getApplicationById(req.params.id);
  if (!application) {
    return res.status(404).json({ message: "Demande introuvable" });
  }
  return res.json(application);
});

/**
 * @openapi
 * /api/admin/applications/{id}/reject:
 *   post:
 *     tags: [Demandes]
 *     summary: Refuser un dossier
 *     description: |
 *       Motifs obligatoires (`reasons` : missing_documents, outdated_file, incomplete_info,
 *       invalid_tax_id, not_eligible, other). `message` est envoyé au candidat par e-mail
 *       (obligatoire avec le motif « other ») ; `note` reste interne.
 *     security:
 *       - bearerAuth: []
 */
router.post("/:id/reject", requireSuperAdmin, async (req, res) => {
  try {
    const updated = await rejectApplication(req.params.id, {
      reasons: req.body?.reasons,
      message: req.body?.message,
      note: req.body?.note,
      reviewer: req.user?.fullName || req.user?.username,
      audit: await auditFromRequest(req),
    });
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/admin/applications/{id}/approve:
 *   post:
 *     tags: [Demandes]
 *     summary: Approuver un dossier et créer l'entreprise
 *     security:
 *       - bearerAuth: []
 */
router.post("/:id/approve", requireSuperAdmin, async (req, res) => {
  try {
    const result = await approveApplication(req.params.id, {
      modules: req.body?.modules,
      message: req.body?.message,
      note: req.body?.note,
      withQuitus: req.body?.withQuitus,
      reviewer: req.user?.fullName || req.user?.username,
      audit: await auditFromRequest(req),
    });
    return res.status(201).json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
