import { Router } from "express";
import { authenticate, requireEmployee } from "../../middleware/auth.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import { listBulletins } from "../../services/paieService.js";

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
 * /api/employee/bulletins:
 *   get:
 *     tags: [Bulletins]
 *     summary: Mes bulletins de paie
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: disponibleOnly
 *         schema: { type: boolean }
 *         description: Si true, uniquement les bulletins validés par le RH (publiés)
 *     responses:
 *       200:
 *         description: Bulletins de l'employé connecté
 */
router.get("/", async (req, res) => {
  const ctx = await resolveEmployeeContext(req, res);
  if (!ctx) return undefined;

  // Toujours limiter l'espace employé aux bulletins validés / payés.
  const bulletins = await listBulletins(ctx.companyId, {
    employeId: ctx.employeeId,
    publishedOnly: true,
  });

  return res.json(bulletins);
});

export default router;
