import { Router } from "express";
import {
  authenticate,
  requireCompanyAction,
  requireCompanyStaff,
  requireModuleAccess,
} from "../../middleware/auth.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import { getPayrollTaxSummary } from "../../services/impotsService.js";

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
 * /api/impots/paie:
 *   get:
 *     tags: [Impôts]
 *     summary: Charges patronales et retenues salariales de l'année
 *     description: >
 *       Agrège les rubriques figées dans les bulletins de paie (hors « Annulé »),
 *       par devise et par mois. Aucune règle propre à un pays : les rubriques sont
 *       celles des Configurations fiscales de l'entreprise.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: annee
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: "{ annee, devises: [{ devise, mois, totaux, rubriques }] }"
 */
router.get("/paie", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await getPayrollTaxSummary(companyId, { annee: req.query.annee }));
});

export default router;
