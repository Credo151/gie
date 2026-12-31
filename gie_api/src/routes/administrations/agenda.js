import { Router } from "express";
import {
  authenticate,
  requireCompanyStaff,
  requireEnabledCompanyModule,
  requireGrantFromMethod,
} from "../../middleware/auth.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import {
  createAgendaEvent,
  deleteAgendaEvent,
  listAgendaEvents,
  listAgendaPeople,
  updateAgendaEvent,
} from "../../services/agendaService.js";

const router = Router();

router.use(
  authenticate,
  requireCompanyStaff,
  requireEnabledCompanyModule("administrations"),
  requireGrantFromMethod("administrations.agendas-rendez-vous"),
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
  return res.json(await listAgendaEvents(companyId));
});

router.get("/personnes", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await listAgendaPeople(companyId));
});

router.post("/", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const event = await createAgendaEvent(companyId, req.body || {}, req.user?.sub);
    return res.status(201).json(event);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.patch("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const event = await updateAgendaEvent(companyId, req.params.id, req.body || {}, req.user?.sub);
    return res.json(event);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const result = await deleteAgendaEvent(companyId, req.params.id, req.user?.sub);
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
