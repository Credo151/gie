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
  createTicket,
  deleteTicket,
  getTicketById,
  listTickets,
  updateTicket,
} from "../../services/supportTicketsService.js";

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

const writeCrm = requireRole(...COMPANY_MANAGER_ROLES);

/**
 * @openapi
 * /api/support-tickets:
 *   get:
 *     tags: [CRM]
 *     summary: Liste des tickets d'assistance
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Tickets
 *   post:
 *     tags: [CRM]
 *     summary: Créer un ticket d'assistance
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Ticket créé
 */
router.get("/", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await listTickets(companyId));
});

router.post("/", writeCrm, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const ticket = await createTicket(companyId, req.body || {});
    return res.status(201).json(ticket);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.get("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  const ticket = await getTicketById(req.params.id, companyId);
  if (!ticket) return res.status(404).json({ message: "Ticket introuvable" });
  return res.json(ticket);
});

router.patch("/:id", writeCrm, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(
      await updateTicket(req.params.id, companyId, req.body || {}),
    );
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/:id", writeCrm, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await deleteTicket(req.params.id, companyId));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
