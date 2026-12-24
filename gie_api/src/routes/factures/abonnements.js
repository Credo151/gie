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
  createAbonnement,
  deleteAbonnement,
  emettreFactureAbonnement,
  genererFacturesAbonnementsEchus,
  getAbonnementById,
  listAbonnements,
  updateAbonnement,
} from "../../services/abonnementsService.js";

const router = Router();

router.use(
  authenticate,
  requireCompanyStaff,
  requireEnabledCompanyModule("factures"),
  requireModuleAccess("factures"),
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

router.get("/", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await listAbonnements(companyId));
});

router.post("/", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.status(201).json(await createAbonnement(companyId, req.body || {}));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.post(
  "/generer-echeances",
  requireRole(...COMPANY_MANAGER_ROLES),
  async (req, res) => {
    const companyId = await getCompanyId(req, res);
    if (companyId == null) return undefined;
    try {
      return res.json(await genererFacturesAbonnementsEchus({ companyId }));
    } catch (err) {
      return res.status(err.status || 500).json({ message: err.message });
    }
  },
);

router.post("/:id/emettre", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.status(201).json(await emettreFactureAbonnement(companyId, req.params.id));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.get("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  const item = await getAbonnementById(req.params.id, companyId);
  if (!item) return res.status(404).json({ message: "Abonnement introuvable" });
  return res.json(item);
});

router.patch("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await updateAbonnement(req.params.id, companyId, req.body || {}));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/:id", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await deleteAbonnement(req.params.id, companyId));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
