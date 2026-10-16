import { Router } from "express";
import {
  authenticate,
  requireCompanyStaff,
  requireModuleAccess,
  requireRole,
} from "../../middleware/auth.js";
import { COMPANY_MANAGER_ROLES } from "../../constants/roles.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import {
  createEmploye,
  deleteEmploye,
  getEmployeById,
  listEmployes,
  updateEmploye,
} from "../../services/employesService.js";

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
 * /api/rh/employes:
 *   get:
 *     tags: [Employés]
 *     summary: Liste des employés de l'entreprise
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Liste triée par date de création
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { $ref: '#/components/schemas/Employe' }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *   post:
 *     tags: [Employés]
 *     summary: Créer un employé
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/EmployeInput' }
 *     responses:
 *       201:
 *         description: Employé créé
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await listEmployes(companyId));
});

router.post("/", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  const body = req.body || {};
  if (!body.fullName || !String(body.fullName).trim()) {
    return res.status(400).json({ message: "Le nom complet est requis" });
  }

  try {
    const result = await createEmploye(companyId, body);
    return res.status(201).json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/rh/employes/{id}:
 *   get:
 *     tags: [Employés]
 *     summary: Détail d'un employé
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Fiche employé
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Employe' }
 *       404:
 *         description: Employé introuvable
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  const employe = await getEmployeById(req.params.id, companyId);
  if (!employe) {
    return res.status(404).json({ message: "Employé introuvable" });
  }

  return res.json(employe);
});

/**
 * @openapi
 * /api/rh/employes/{id}:
 *   patch:
 *     tags: [Employés]
 *     summary: Modifier un employé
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
 *           schema: { $ref: '#/components/schemas/EmployeInput' }
 *     responses:
 *       200:
 *         description: Employé mis à jour
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Employe' }
 *       404:
 *         description: Employé introuvable
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *   delete:
 *     tags: [Employés]
 *     summary: Supprimer un employé (soft delete)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Employé supprimé
 *       404:
 *         description: Employé introuvable
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.patch("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  try {
    const updated = await updateEmploye(req.params.id, companyId, req.body || {});
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/:id", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  try {
    const result = await deleteEmploye(req.params.id, companyId);
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
