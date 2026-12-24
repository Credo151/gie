import { Router } from "express";
import {
  authenticate,
  requireCompanyStaff,
  requireEnabledCompanyModule,
  requireModuleAccess,
  requireRole,
} from "../../middleware/auth.js";
import { COMPANY_MANAGER_ROLES } from "../../constants/roles.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import {
  createCodePromo,
  deleteCodePromo,
  evaluateCodePromo,
  getCodePromoById,
  listCodesPromo,
  updateCodePromo,
} from "../../services/codesPromoService.js";

const router = Router();

router.use(
  authenticate,
  requireCompanyStaff,
  requireEnabledCompanyModule("factures"),
  requireModuleAccess("factures"),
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
 * /api/factures/codes-promo:
 *   get:
 *     tags: [Factures]
 *     summary: Liste des codes promo
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Liste des codes promo
 *   post:
 *     tags: [Factures]
 *     summary: Créer un code promo
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Code promo créé
 */
router.get("/", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await listCodesPromo(companyId));
});

router.post("/", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  try {
    const created = await createCodePromo(companyId, req.body || {});
    return res.status(201).json(created);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/factures/codes-promo/{id}:
 *   get:
 *     tags: [Factures]
 *     summary: Détail d'un code promo
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Fiche code promo
 *   patch:
 *     tags: [Factures]
 *     summary: Modifier un code promo
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Code promo mis à jour
 *   delete:
 *     tags: [Factures]
 *     summary: Supprimer un code promo
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Code promo supprimé
 */
router.post("/verifier", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const baseBrut = Number(req.body?.montantBrut ?? req.body?.baseBrut ?? 0) || 0;
    const result = await evaluateCodePromo(companyId, req.body?.code || "", {
      baseBrut,
      checkMinAchat: baseBrut > 0,
    });
    if (!result) {
      return res.status(400).json({ message: "Indiquez un code promo." });
    }
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 400).json({ message: err.message });
  }
});

router.get("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  const item = await getCodePromoById(req.params.id, companyId);
  if (!item) {
    return res.status(404).json({ message: "Code promo introuvable" });
  }
  return res.json(item);
});

router.patch("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  try {
    const updated = await updateCodePromo(req.params.id, companyId, req.body || {});
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/:id", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  try {
    const result = await deleteCodePromo(req.params.id, companyId);
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
