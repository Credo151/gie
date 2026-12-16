import { Router } from "express";
import { authenticate, requireEmployee } from "../../middleware/auth.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import { getEmployeById } from "../../services/employesService.js";
import {
  createConge,
  getCongeById,
  listConges,
  cancelCongeForEmploye,
} from "../../services/congesService.js";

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
 * /api/employee/conges:
 *   get:
 *     tags: [Mes congés]
 *     summary: Mes demandes de congé
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: statut
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Congés de l'employé connecté
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { $ref: '#/components/schemas/Conge' }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *   post:
 *     tags: [Mes congés]
 *     summary: Nouvelle demande de congé
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CongeInput' }
 *     responses:
 *       201:
 *         description: Demande créée (statut En attente)
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/", async (req, res) => {
  const ctx = await resolveEmployeeContext(req, res);
  if (!ctx) return undefined;

  return res.json(
    await listConges(ctx.companyId, {
      employeId: ctx.employeeId,
      statut: req.query.statut || undefined,
    }),
  );
});

router.post("/", async (req, res) => {
  const ctx = await resolveEmployeeContext(req, res);
  if (!ctx) return undefined;

  const body = { ...(req.body || {}) };

  body.typeConge = String(body.typeConge || "").trim();
  body.motif = String(body.motif || "").trim();

  if (!body.typeConge || !body.nbJours) {
    return res.status(400).json({ message: "Type de congé et durée requis" });
  }
  if (!body.motif) {
    return res.status(400).json({ message: "Indiquez le motif de la demande" });
  }

  const employe = await getEmployeById(ctx.employeeId, ctx.companyId);
  if (!employe) {
    return res.status(404).json({ message: "Fiche employé introuvable" });
  }

  body.employeId = ctx.employeeId;
  body.fullName = body.fullName || employe.fullName;
  body.departement = body.departement || employe.departement;
  body.statut = "En attente";

  try {
    const created = await createConge(ctx.companyId, body);
    return res.status(201).json(created);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/employee/conges/{id}:
 *   get:
 *     tags: [Mes congés]
 *     summary: Détail d'une de mes demandes
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Détail congé
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Conge' }
 *       404:
 *         description: Demande introuvable
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/:id", async (req, res) => {
  const ctx = await resolveEmployeeContext(req, res);
  if (!ctx) return undefined;

  const conge = await getCongeById(req.params.id, ctx.companyId);
  if (!conge || Number(conge.employeId) !== ctx.employeeId) {
    return res.status(404).json({ message: "Demande introuvable" });
  }

  return res.json(conge);
});

router.delete("/:id", async (req, res) => {
  const ctx = await resolveEmployeeContext(req, res);
  if (!ctx) return undefined;

  try {
    await cancelCongeForEmploye(
      ctx.companyId,
      req.params.id,
      ctx.employeeId,
    );
    return res.json({ ok: true, message: "Demande annulée" });
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
