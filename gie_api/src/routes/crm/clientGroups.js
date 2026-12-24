import { Router } from "express";
import {
  authenticate,
  requireCompanyStaff,
  requireEnabledCompanyModule,
  requireModuleAccess,
  requireRole,
} from "../../middleware/auth.js";
import { COMPANY_MANAGER_ROLES } from "../../constants/roles.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import {
  addMembersToGroup,
  createClientGroup,
  deleteClientGroup,
  getClientGroupById,
  listClientGroupsWithCounts,
  removeMemberFromGroup,
  updateClientGroup,
} from "../../services/clientGroupsService.js";

const router = Router();

router.use(
  authenticate,
  requireCompanyStaff,
  requireEnabledCompanyModule("crm"),
  requireModuleAccess("crm"),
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
 * /api/client-groups:
 *   get:
 *     tags: [CRM]
 *     summary: Liste des groupes clients (avec effectif)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Groupes
 *   post:
 *     tags: [CRM]
 *     summary: Créer un groupe client
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Groupe créé
 */
router.get("/", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await listClientGroupsWithCounts(companyId));
});

router.post("/", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const group = await createClientGroup(companyId, req.body || {});
    return res.status(201).json(group);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/client-groups/{id}:
 *   get:
 *     tags: [CRM]
 *     summary: Détail d'un groupe
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Groupe
 *   patch:
 *     tags: [CRM]
 *     summary: Modifier un groupe
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Groupe mis à jour
 *   delete:
 *     tags: [CRM]
 *     summary: Soft-delete d'un groupe
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Groupe supprimé
 */
router.get("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  const group = await getClientGroupById(req.params.id, companyId);
  if (!group) return res.status(404).json({ message: "Groupe introuvable" });
  return res.json(group);
});

router.post("/:id/members", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const result = await addMembersToGroup(
      req.params.id,
      companyId,
      req.body?.clientIds || [],
    );
    return res.status(201).json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete(
  "/:id/members/:clientId",
  requireRole(...COMPANY_MANAGER_ROLES),
  async (req, res) => {
    const companyId = await getCompanyId(req, res);
    if (companyId == null) return undefined;
    try {
      return res.json(
        await removeMemberFromGroup(
          req.params.id,
          companyId,
          req.params.clientId,
        ),
      );
    } catch (err) {
      return res.status(err.status || 500).json({ message: err.message });
    }
  },
);

router.patch("/:id", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const group = await updateClientGroup(
      req.params.id,
      companyId,
      req.body || {},
    );
    return res.json(group);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/:id", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await deleteClientGroup(req.params.id, companyId));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
