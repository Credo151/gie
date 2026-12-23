import { Router } from "express";
import { authenticate, requireEmployee } from "../../middleware/auth.js";
import { getEmployeById } from "../../services/employesService.js";
import {
  createConge,
  getCongeById,
  listConges,
  cancelCongeForEmploye,
} from "../../services/congesService.js";
import {
  getEmployeLeaveBalances,
  listLeaveTypes,
  parseYear,
} from "../../services/leaveTypesService.js";
import { resolveEmployeeContext } from "./context.js";

const router = Router();

router.use(authenticate, requireEmployee);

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
 * /api/employee/conges/types:
 *   get:
 *     tags: [Mes congés]
 *     summary: Types de congés proposés par l'entreprise
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Types actifs (libellé, quota annuel ou null si hors quota, report maximum)
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/types", async (req, res) => {
  const ctx = await resolveEmployeeContext(req, res);
  if (!ctx) return undefined;
  return res.json(await listLeaveTypes(ctx.companyId, { activeOnly: true }));
});

/**
 * @openapi
 * /api/employee/conges/soldes:
 *   get:
 *     tags: [Mes congés]
 *     summary: Mes soldes de congés par type pour une année
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: annee
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: "{ annee, types: [{ label, available, used, pending, remaining, carryOver, unlimited }], summary }"
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/soldes", async (req, res) => {
  const ctx = await resolveEmployeeContext(req, res);
  if (!ctx) return undefined;
  const conges = await listConges(ctx.companyId, { employeId: ctx.employeeId });
  return res.json(
    await getEmployeLeaveBalances(ctx.companyId, ctx.employeeId, conges, parseYear(req.query.annee)),
  );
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
