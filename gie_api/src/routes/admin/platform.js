import { Router } from "express";
import {
  authenticate,
  requirePlatformStaff,
  requireSuperAdmin,
} from "../../middleware/auth.js";
import {
  createGieUser,
  deleteGieUser,
  getActivityLog,
  getGieUserById,
  getModulesOverview,
  getKppaySettings,
  getPlatformSettings,
  listCompanyAccounts,
  listGieUsers,
  updateDefaultModules,
  updateGieUser,
  updateGieUserStatus,
  updateKppaySettings,
  updatePlatformSettings,
} from "../../services/adminPlatformService.js";
import {
  createPricingPlan,
  deletePricingPlan,
  listPricingPlans,
  reorderPricingPlans,
  updatePricingPlan,
} from "../../services/pricingPlansService.js";
import { auditFromRequest } from "../../utils/requestMeta.js";

const router = Router();

router.use(authenticate, requirePlatformStaff);

/**
 * @openapi
 * /api/admin/platform/accounts:
 *   get:
 *     tags: [Comptes]
 *     summary: Comptes entreprises (admin, RH)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Liste des comptes
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/accounts", async (_req, res) => {
  return res.json(await listCompanyAccounts());
});

/**
 * @openapi
 * /api/admin/platform/gie-users:
 *   get:
 *     tags: [Utilisateurs GIE]
 *     summary: Staff plateforme (super-admin, finance, support, ops)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Liste du staff GIE
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *   post:
 *     tags: [Utilisateurs GIE]
 *     summary: Créer un utilisateur staff GIE (super-admin uniquement)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [fullName, email, role]
 *             properties:
 *               fullName: { type: string }
 *               email: { type: string, format: email }
 *               role:
 *                 type: string
 *                 enum: [super_admin, gie_finance, gie_support, gie_ops]
 *     responses:
 *       201:
 *         description: Utilisateur créé avec mot de passe temporaire
 *       403:
 *         description: Réservé au super-admin
 */
router.get("/gie-users", async (_req, res) => {
  return res.json(await listGieUsers());
});

router.post("/gie-users", requireSuperAdmin, async (req, res) => {
  try {
    const result = await createGieUser(req.body || {}, await auditFromRequest(req));
    return res.status(201).json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.get("/gie-users/:id", async (req, res) => {
  const user = await getGieUserById(req.params.id);
  if (!user) {
    return res.status(404).json({ message: "Utilisateur introuvable" });
  }
  return res.json(user);
});

router.patch("/gie-users/:id", requireSuperAdmin, async (req, res) => {
  try {
    return res.json(await updateGieUser(req.params.id, req.body || {}));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.patch("/gie-users/:id/status", requireSuperAdmin, async (req, res) => {
  try {
    return res.json(
      await updateGieUserStatus(req.params.id, req.body?.status, req.user?.sub),
    );
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/gie-users/:id", requireSuperAdmin, async (req, res) => {
  try {
    return res.json(await deleteGieUser(req.params.id, req.user?.sub));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/admin/platform/modules:
 *   get:
 *     tags: [Modules]
 *     summary: Vue d'ensemble des modules
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Adoption par module
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/modules", async (_req, res) => {
  return res.json(await getModulesOverview());
});

/**
 * @openapi
 * /api/admin/platform/modules/defaults:
 *   put:
 *     tags: [Modules]
 *     summary: Modules par défaut (nouvelle entreprise)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [modules]
 *             properties:
 *               modules:
 *                 type: array
 *                 items: { type: string }
 *     responses:
 *       200:
 *         description: Paramètres mis à jour
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.put("/modules/defaults", requireSuperAdmin, async (req, res) => {
  try {
    const updated = await updateDefaultModules(req.body?.modules);
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/admin/platform/activity:
 *   get:
 *     tags: [Journal d'activité]
 *     summary: Journal d'activité
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 50, maximum: 100 }
 *     responses:
 *       200:
 *         description: Événements récents
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/activity", async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 100);
  return res.json(await getActivityLog(limit));
});

/**
 * @openapi
 * /api/admin/platform/settings:
 *   get:
 *     tags: [Paramètres plateforme]
 *     summary: Paramètres plateforme
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Nom, e-mail support, modules par défaut
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *   put:
 *     tags: [Paramètres plateforme]
 *     summary: Mettre à jour les paramètres plateforme
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Paramètres mis à jour
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/settings", async (_req, res) => {
  return res.json(await getPlatformSettings());
});

/**
 * @openapi
 * /api/admin/platform/kppay:
 *   get:
 *     tags: [Paramètres plateforme]
 *     summary: Configuration KPPAY
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Passerelle KPPAY
 *   put:
 *     tags: [Paramètres plateforme]
 *     summary: Mettre à jour KPPAY
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: KPPAY mis à jour
 */
router.get("/kppay", async (_req, res) => {
  return res.json(await getKppaySettings());
});

router.put("/kppay", requireSuperAdmin, async (req, res) => {
  try {
    return res.json(await updateKppaySettings(req.body || {}));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/admin/platform/pricing-plans:
 *   get:
 *     tags: [Paramètres plateforme]
 *     summary: Offres de la page des tarifs (brouillons compris)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Offres dans l'ordre d'affichage
 *   post:
 *     tags: [Paramètres plateforme]
 *     summary: Créer une offre (super-admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Offre créée
 * /api/admin/platform/pricing-plans/order:
 *   put:
 *     tags: [Paramètres plateforme]
 *     summary: Réordonner les offres (ids dans l'ordre voulu)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Offres réordonnées
 * /api/admin/platform/pricing-plans/{id}:
 *   put:
 *     tags: [Paramètres plateforme]
 *     summary: Modifier, publier ou dépublier une offre (super-admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Offre mise à jour
 *   delete:
 *     tags: [Paramètres plateforme]
 *     summary: Supprimer une offre (super-admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Offre supprimée
 */
router.get("/pricing-plans", async (_req, res) => {
  try {
    return res.json(await listPricingPlans());
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.post("/pricing-plans", requireSuperAdmin, async (req, res) => {
  try {
    return res
      .status(201)
      .json(await createPricingPlan(req.body || {}, await auditFromRequest(req)));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.put("/pricing-plans/order", requireSuperAdmin, async (req, res) => {
  try {
    return res.json(await reorderPricingPlans(req.body?.ids, await auditFromRequest(req)));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.put("/pricing-plans/:id", requireSuperAdmin, async (req, res) => {
  try {
    return res.json(
      await updatePricingPlan(req.params.id, req.body || {}, await auditFromRequest(req)),
    );
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/pricing-plans/:id", requireSuperAdmin, async (req, res) => {
  try {
    return res.json(await deletePricingPlan(req.params.id, await auditFromRequest(req)));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.put("/settings", requireSuperAdmin, async (req, res) => {
  try {
    const updated = await updatePlatformSettings(req.body || {});
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
