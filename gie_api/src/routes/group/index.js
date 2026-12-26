import { Router } from "express";
import { authenticate, requireCompanyStaff } from "../../middleware/auth.js";
import { requireHoldingAdmin } from "../../middleware/groupAuth.js";
import {
  createSubsidiaryForHolding,
  getGroupOverview,
  listHoldingMothers,
  deleteSubsidiaryForHolding,
  getSubsidiaryDeletionImpact,
  getSubsidiaryDetail,
  requestSubsidiaryQuitus,
  resendSubsidiaryCredentials,
  syncSubsidiariesFromHolding,
  updateSubsidiaryModules,
  updateSubsidiaryProfile,
  updateSubsidiaryStatus,
} from "../../services/groupService.js";
import { auditFromRequest } from "../../utils/requestMeta.js";

const router = Router();

router.use(authenticate, requireCompanyStaff, requireHoldingAdmin);

/**
 * @openapi
 * /api/group/overview:
 *   get:
 *     tags: [Groupe]
 *     summary: Vue consolidée du siège et de ses filiales
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Statistiques agrégées et liste des filiales
 *       403:
 *         description: Réservé aux administrateurs de siège (holding)
 */
router.get("/overview", async (req, res) => {
  try {
    const overview = await getGroupOverview(req.user.companyId);
    return res.json(overview);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.get("/mothers", async (req, res) => {
  try {
    const mothers = await listHoldingMothers(req.user.companyId);
    return res.json(mothers);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/group/subsidiaries:
 *   get:
 *     tags: [Groupe]
 *     summary: Liste des filiales du siège
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Filiales rattachées
 *   post:
 *     tags: [Groupe]
 *     summary: Créer une filiale rattachée au siège
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, adminEmail]
 *             properties:
 *               name: { type: string }
 *               country: { type: string }
 *               adminEmail: { type: string }
 *               adminFullName: { type: string }
 *               modules:
 *                 type: array
 *                 items: { type: string }
 *     responses:
 *       201:
 *         description: Filiale créée avec compte administrateur
 */
router.get("/subsidiaries", async (req, res) => {
  try {
    const overview = await getGroupOverview(req.user.companyId);
    return res.json(overview.subsidiaries);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.post("/subsidiaries", async (req, res) => {
  try {
    const result = await createSubsidiaryForHolding(
      req.user.companyId,
      req.body || {},
      await auditFromRequest(req),
    );
    return res.status(201).json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.get("/subsidiaries/:id", async (req, res) => {
  try {
    return res.json(
      await getSubsidiaryDetail(req.user.companyId, req.params.id),
    );
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.patch("/subsidiaries/:id", async (req, res) => {
  try {
    const updated = await updateSubsidiaryProfile(
      req.user.companyId,
      req.params.id,
      req.body || {},
      await auditFromRequest(req),
    );
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.patch("/subsidiaries/:id/status", async (req, res) => {
  const status = req.body?.status;
  if (!status) {
    return res.status(400).json({ message: "Le statut est requis" });
  }

  try {
    const updated = await updateSubsidiaryStatus(
      req.user.companyId,
      req.params.id,
      status,
    );
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/group/subsidiaries/{id}/quitus-request:
 *   post:
 *     tags: [Groupe]
 *     summary: Envoyer / relancer la demande de création de la société Quitus d'une mère ou filiale
 *     security:
 *       - bearerAuth: []
 */
router.post("/subsidiaries/:id/quitus-request", async (req, res) => {
  try {
    const result = await requestSubsidiaryQuitus(
      req.user.companyId,
      req.params.id,
      await auditFromRequest(req),
      { reactiver: req.body?.reactiver === true },
    );
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/group/subsidiaries/{id}/resend-credentials:
 *   post:
 *     tags: [Groupe]
 *     summary: Renvoyer l'e-mail d'accès de l'administrateur d'une mère ou filiale
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     responses:
 *       200:
 *         description: "{ email, emailSent, emailSimulated, emailError }"
 *       409:
 *         description: Compte désactivé ou mot de passe déjà défini
 */
router.post("/subsidiaries/:id/resend-credentials", async (req, res) => {
  try {
    return res.json(
      await resendSubsidiaryCredentials(
        req.user.companyId,
        req.params.id,
        await auditFromRequest(req),
      ),
    );
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/** Nombre d'entités rattachées qui seront supprimées avec celle-ci (message de confirmation). */
router.get("/subsidiaries/:id/deletion-impact", async (req, res) => {
  try {
    return res.json(
      await getSubsidiaryDeletionImpact(req.user.companyId, req.params.id),
    );
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/subsidiaries/:id", async (req, res) => {
  try {
    const result = await deleteSubsidiaryForHolding(
      req.user.companyId,
      req.params.id,
      await auditFromRequest(req),
    );
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/group/subsidiaries/{id}/modules:
 *   put:
 *     tags: [Groupe]
 *     summary: Activer / suspendre les modules d'une filiale (plafond = siège)
 *     security:
 *       - bearerAuth: []
 */
router.put("/subsidiaries/:id/modules", async (req, res) => {
  try {
    const updated = await updateSubsidiaryModules(
      req.user.companyId,
      req.params.id,
      req.body?.modules,
      await auditFromRequest(req),
    );
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/group/sync-subsidiaries:
 *   post:
 *     tags: [Groupe]
 *     summary: Synchroniser offre Quitus + modules des filiales depuis le siège
 *     security:
 *       - bearerAuth: []
 */
router.post("/sync-subsidiaries", async (req, res) => {
  try {
    const result = await syncSubsidiariesFromHolding(
      req.user.companyId,
      await auditFromRequest(req),
    );
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
