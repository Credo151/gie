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
  createNoteCredit,
  deleteNoteCredit,
  getNoteCreditById,
  listNotesCredit,
  nextNoteNumero,
  updateNoteCredit,
} from "../../services/notesCreditService.js";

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
  return res.json(await listNotesCredit(companyId));
});

router.get("/suivant", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json({ numero: await nextNoteNumero(companyId) });
});

router.post("/", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const created = await createNoteCredit(companyId, req.body || {});
    return res.status(201).json(created);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.get("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  const note = await getNoteCreditById(req.params.id, companyId);
  if (!note) return res.status(404).json({ message: "Note de crédit introuvable" });
  return res.json(note);
});

router.patch("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await updateNoteCredit(req.params.id, companyId, req.body || {}));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/:id", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await deleteNoteCredit(req.params.id, companyId));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
