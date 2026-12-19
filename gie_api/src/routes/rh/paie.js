import { Router } from "express";
import {
  authenticate,
  requireCompanyAction,
  requireCompanyStaff,
  requireModuleAccess,
  requireRole,
} from "../../middleware/auth.js";
import { COMPANY_MANAGER_ROLES } from "../../constants/roles.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import {
  autoGenerateIfDue,
  generateBulletinsForMonth,
  getBulletinById,
  listBulletins,
  recalculateBulletins,
  updateBulletinStatut,
} from "../../services/paieService.js";

const router = Router();

router.use(
  authenticate,
  requireCompanyStaff,
  requireModuleAccess("rh"),
  requireCompanyAction("salaires_voir"),
);

async function getCompanyId(req, res) {
  try {
    const companyId = await requireResolvedCompanyId(req);
    await assertCompanyActive(companyId);
    return companyId;
  } catch (err) {
    res.status(err.status || 400).json({ message: err.message });
    return null;
  }
}

/**
 * @openapi
 * /api/rh/paie:
 *   get:
 *     tags: [Paie]
 *     summary: Liste des bulletins de paie
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: mois
 *         schema: { type: integer }
 *       - in: query
 *         name: annee
 *         schema: { type: integer }
 *       - in: query
 *         name: employeId
 *         schema: { type: integer }
 *       - in: query
 *         name: departement
 *         schema: { type: string }
 *       - in: query
 *         name: statut
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Bulletins de paie
 */
router.get("/", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  const filters = {
    mois: req.query.mois,
    annee: req.query.annee,
    employeId: req.query.employeId,
    departement: req.query.departement,
    statut: req.query.statut,
  };

  return res.json(await listBulletins(companyId, filters));
});

/**
 * @openapi
 * /api/rh/paie/auto-generate:
 *   post:
 *     tags: [Paie]
 *     summary: Génération automatique si échéance atteinte
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Résultat de la génération auto
 */
router.post("/auto-generate", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  try {
    const result = await autoGenerateIfDue(companyId, req.body || {});
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/rh/paie/generate:
 *   post:
 *     tags: [Paie]
 *     summary: Générer les bulletins pour un mois
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [mois, annee]
 *             properties:
 *               mois: { type: integer }
 *               annee: { type: integer }
 *               defaultStatut: { type: string }
 *     responses:
 *       200:
 *         description: Bulletins générés
 */
router.post("/generate", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  const { mois, annee } = req.body || {};
  if (!mois || !annee) {
    return res.status(400).json({ message: "Mois et année requis" });
  }

  try {
    const result = await generateBulletinsForMonth(
      companyId,
      mois,
      annee,
      req.body || {},
    );
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * Recalcule les bulletins « En attente » avec les salaires et paramètres fiscaux actuels.
 */
router.post("/recalculate", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  const { mois = null, annee = null, employeId = null } = req.body || {};

  try {
    const updatedCount = await recalculateBulletins(companyId, {
      mois,
      annee,
      employeId,
    });
    return res.json({ updatedCount });
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/rh/paie/{id}:
 *   get:
 *     tags: [Paie]
 *     summary: Détail d'un bulletin
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Bulletin de paie
 *       404:
 *         description: Bulletin introuvable
 */
router.get("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  const bulletin = await getBulletinById(req.params.id, companyId);
  if (!bulletin) {
    return res.status(404).json({ message: "Bulletin introuvable" });
  }
  return res.json(bulletin);
});

/**
 * @openapi
 * /api/rh/paie/{id}/statut:
 *   patch:
 *     tags: [Paie]
 *     summary: Mettre à jour le statut d'un bulletin
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [statut]
 *             properties:
 *               statut:
 *                 type: string
 *                 enum: [En attente, Validé, Payé, Annulé]
 *     responses:
 *       200:
 *         description: Bulletin mis à jour
 */
router.patch("/:id/statut", requireCompanyAction("paie_valider"), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  try {
    const updated = await updateBulletinStatut(
      req.params.id,
      companyId,
      req.body?.statut,
    );
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
