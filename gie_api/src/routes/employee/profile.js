import { Router } from "express";
import { authenticate, requireEmployee } from "../../middleware/auth.js";
import { getEmployeById } from "../../services/employesService.js";
import { resolveEmployeeContext } from "./context.js";

const router = Router();

router.use(authenticate, requireEmployee);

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
