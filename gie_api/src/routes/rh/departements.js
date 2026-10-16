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
  createDepartement,
  deleteDepartement,
  getDepartementById,
  listDepartements,
  updateDepartement,
} from "../../services/departementsService.js";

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
 * /api/rh/departements:
 *   get:
 *     tags: [Départements]
 *     summary: Liste des départements
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Liste des départements
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *   post:
 *     tags: [Départements]
 *     summary: Créer un département
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Département créé
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await listDepartements(companyId));
});

router.post("/", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  try {
    const created = await createDepartement(companyId, req.body || {});
    return res.status(201).json(created);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/rh/departements/{id}:
 *   get:
 *     tags: [Départements]
 *     summary: Détail d'un département
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Fiche département
 *       404:
 *         description: Département introuvable
 *   patch:
 *     tags: [Départements]
 *     summary: Modifier un département
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Département mis à jour
 *       404:
 *         description: Département introuvable
 *   delete:
 *     tags: [Départements]
 *     summary: Supprimer un département
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Département supprimé
 *       404:
 *         description: Département introuvable
 */
router.get("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  const departement = await getDepartementById(req.params.id, companyId);
  if (!departement) {
    return res.status(404).json({ message: "Département introuvable" });
  }
  return res.json(departement);
});

router.patch("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  try {
    const updated = await updateDepartement(
      req.params.id,
      companyId,
      req.body || {},
    );
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/:id", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  try {
    const result = await deleteDepartement(req.params.id, companyId);
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
