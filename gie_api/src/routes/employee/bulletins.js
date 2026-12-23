import { Router } from "express";
import { authenticate, requireEmployee } from "../../middleware/auth.js";
import { listBulletins } from "../../services/paieService.js";
import { resolveEmployeeContext } from "./context.js";

const router = Router();

router.use(authenticate, requireEmployee);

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
