import { Router } from "express";
import { authenticate, requireEmployee } from "../../middleware/auth.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import { getEmployeById } from "../../services/employesService.js";

const router = Router();

router.use(authenticate, requireEmployee);

async function resolveEmployeeContext(req, res) {
  try {
    const companyId = await requireResolvedCompanyId(req);
    await assertCompanyActive(companyId);
    const employeeId = Number(req.user.employeeId);
    if (!employeeId || Number.isNaN(employeeId)) {
      res.status(403).json({ message: "Fiche employé non liée au compte" });
      return null;
    }
    return { companyId, employeeId };
  } catch (err) {
    res.status(err.status || 400).json({ message: err.message });
    return null;
  }
}

/**
 * @openapi
 * /api/employee/me:
 *   get:
 *     tags: [Profil]
 *     summary: Ma fiche employé
 *     description: Retourne la fiche liée au compte connecté (JWT `employeeId`).
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Fiche employé
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Employe' }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         description: Accès réservé au portail employé
 */
router.get("/", async (req, res) => {
  const ctx = await resolveEmployeeContext(req, res);
  if (!ctx) return undefined;

  const employe = await getEmployeById(ctx.employeeId, ctx.companyId);
  if (!employe) {
    return res.status(404).json({ message: "Fiche employé introuvable" });
  }
  return res.json(employe);
});

export default router;
