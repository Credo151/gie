import { Router } from "express";
import {
  authenticate,
  requireCompanyStaff,
  requireModuleAccess,
  requireRole,
} from "../../middleware/auth.js";
import { COMPANY_STAFF_ROLES } from "../../constants/roles.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import {
  createConge,
  getCongeById,
  listConges,
  updateCongeStatut,
} from "../../services/congesService.js";
import {
  getEmployeLeaveBalances,
  listLeaveTypes,
  parseYear,
} from "../../services/leaveTypesService.js";
import { one } from "../../db/client.js";

async function resolveValidePar(req, statut, valideParFromBody) {
  if (!["Validé", "Refusé"].includes(statut)) {
    return valideParFromBody;
  }
  const userId = Number(req.user?.sub);
  if (userId) {
    const row = await one("SELECT full_name, username FROM users WHERE id = ?", [
      userId,
    ]);
    const name = row?.full_name?.trim() || row?.username?.trim();
    if (name) return name;
  }
  return valideParFromBody?.trim() || "Responsable RH";
}

const router = Router();

router.use(authenticate, requireCompanyStaff, requireModuleAccess("rh"));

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
 * /api/rh/conges:
 *   get:
 *     tags: [Congés]
 *     summary: Liste des demandes de congé
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: statut
 *         schema: { type: string }
 *       - in: query
 *         name: employeId
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Liste des congés
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { $ref: '#/components/schemas/Conge' }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *   post:
 *     tags: [Congés]
 *     summary: Créer une demande de congé (saisie RH)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CongeInput' }
 *     responses:
 *       201:
 *         description: Demande créée
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  return res.json(
    await listConges(companyId, {
      statut: req.query.statut || undefined,
      employeId: req.query.employeId || undefined,
    }),
  );
});

router.post("/", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  const body = { ...req.body };
  body.typeConge = String(body.typeConge || "").trim();
  body.motif = String(body.motif || "").trim();

  if (!body.typeConge || !body.nbJours) {
    return res.status(400).json({ message: "Type de congé et durée requis" });
  }
  if (!body.motif) {
    return res.status(400).json({ message: "Indiquez le motif de la demande" });
  }

  if (!body.employeId) {
    return res.status(400).json({ message: "Employé requis" });
  }

  body.statut = body.statut || "En attente";

  try {
    const created = await createConge(companyId, body);
    return res.status(201).json(created);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/rh/conges/types:
 *   get:
 *     tags: [Congés]
 *     summary: Types de congés actifs de l'entreprise (formulaires de demande)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Types actifs
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/types", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await listLeaveTypes(companyId, { activeOnly: true }));
});

/**
 * @openapi
 * /api/rh/conges/soldes:
 *   get:
 *     tags: [Congés]
 *     summary: Soldes de congés d'un employé par type pour une année
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: employeId
 *         required: true
 *         schema: { type: integer }
 *       - in: query
 *         name: annee
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: "{ annee, types: [...], summary }"
 *       400:
 *         description: Employé requis
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/soldes", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  const employeId = Number(req.query.employeId);
  if (!employeId) return res.status(400).json({ message: "Employé requis" });
  const conges = await listConges(companyId, { employeId });
  return res.json(
    await getEmployeLeaveBalances(companyId, employeId, conges, parseYear(req.query.annee)),
  );
});

/**
 * @openapi
 * /api/rh/conges/{id}:
 *   get:
 *     tags: [Congés]
 *     summary: Détail d'une demande de congé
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
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  const conge = await getCongeById(req.params.id, companyId);
  if (!conge) {
    return res.status(404).json({ message: "Demande introuvable" });
  }

  return res.json(conge);
});

/**
 * @openapi
 * /api/rh/conges/{id}/statut:
 *   patch:
 *     tags: [Congés]
 *     summary: Valider ou refuser une demande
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
 *                 enum: [Validé, Refusé, En attente]
 *               validePar: { type: string }
 *               commentaireRh: { type: string }
 *               deduireCongeAnnuel:
 *                 type: boolean
 *                 description: Imputer la demande sur le congé annuel (types déductibles, ex. Permission)
 *     responses:
 *       200:
 *         description: Statut mis à jour
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.patch("/:id/statut", requireRole(...COMPANY_STAFF_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  const { statut, validePar, commentaireRh, deduireCongeAnnuel } = req.body || {};

  if (!["Validé", "Refusé", "En attente"].includes(statut)) {
    return res.status(400).json({ message: "Statut invalide" });
  }

  try {
    const updated = await updateCongeStatut(companyId, req.params.id, {
      statut,
      validePar: await resolveValidePar(req, statut, validePar),
      commentaireRh,
      deduireCongeAnnuel,
    });
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
