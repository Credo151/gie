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
  createClient,
  createClientsBatch,
  deleteClient,
  getClientById,
  listClients,
  updateClient,
} from "../../services/clientsService.js";
import { synchroniserTiersQuitusGroupe } from "../../services/quitusTiersSync.js";

const router = Router();

router.use(authenticate, requireCompanyStaff);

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
 * Lecture : module CRM (écriture réservée aux managers avec CRM).
 * Les company_admin / rh_manager passent requireModuleAccess sans filtre JWT.
 * Pour la facturation, openRead sur GET permet aussi le staff factures via un
 * second middleware optionnel — en pratique company_admin a tous les modules.
 */
const readCrm = requireModuleAccess("crm", { openRead: true });
const writeCrm = [
  requireEnabledCompanyModule("crm"),
  requireModuleAccess("crm"),
  requireRole(...COMPANY_MANAGER_ROLES),
];

/**
 * @openapi
 * /api/clients:
 *   get:
 *     tags: [CRM]
 *     summary: Liste des clients
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Liste des clients de l'entreprise
 *   post:
 *     tags: [CRM]
 *     summary: Créer un client
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Client créé
 */
router.get("/", readCrm, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await listClients(companyId));
});

router.post("/", ...writeCrm, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const client = await createClient(companyId, req.body || {});
    const quitusSync = await synchroniserTiersQuitusGroupe(companyId, client, "enregistrer");
    return res.status(201).json({ ...client, quitusSync });
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/clients/batch:
 *   post:
 *     tags: [CRM]
 *     summary: Créer plusieurs clients
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Clients créés
 */
router.post("/batch", ...writeCrm, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  const items = Array.isArray(req.body)
    ? req.body
    : Array.isArray(req.body?.clients)
      ? req.body.clients
      : [];
  try {
    const bilan = await createClientsBatch(companyId, items);
    // Une synchro Quitus par client peut être longue : elle ne bloque pas
    // l'import, et les échecs rejouables partent en file d'attente.
    if (bilan.created.length) {
      void (async () => {
        for (const client of bilan.created) {
          await synchroniserTiersQuitusGroupe(companyId, client, "enregistrer");
        }
      })();
    }
    return res.status(201).json(bilan);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/clients/{id}:
 *   get:
 *     tags: [CRM]
 *     summary: Détail d'un client
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Client
 *       404:
 *         description: Introuvable
 *   patch:
 *     tags: [CRM]
 *     summary: Modifier un client
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Client mis à jour
 *   delete:
 *     tags: [CRM]
 *     summary: Soft-delete d'un client
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Client supprimé
 */
router.get("/:id", readCrm, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  const client = await getClientById(req.params.id, companyId);
  if (!client) return res.status(404).json({ message: "Client introuvable" });
  return res.json(client);
});

router.patch("/:id", ...writeCrm, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const client = await updateClient(req.params.id, companyId, req.body || {});
    const quitusSync = await synchroniserTiersQuitusGroupe(companyId, client, "enregistrer");
    return res.json({ ...client, quitusSync });
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/:id", ...writeCrm, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const supprime = await deleteClient(req.params.id, companyId);
    const quitusSync = await synchroniserTiersQuitusGroupe(companyId, { id: supprime.id }, "retirer");
    return res.json({ ...supprime, quitusSync });
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
