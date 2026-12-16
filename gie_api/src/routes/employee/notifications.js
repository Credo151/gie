import { Router } from "express";
import { authenticate, requireEmployee } from "../../middleware/auth.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import {
  listNotificationsForUser,
  markAllNotificationsRead,
  markNotificationRead,
} from "../../services/employeeNotificationsService.js";

const router = Router();

router.use(authenticate, requireEmployee);

async function resolveCompany(req, res) {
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
  const companyId = await resolveCompany(req, res);
  if (companyId == null) return undefined;
  return res.json(await listNotificationsForUser(companyId, req.user.sub));
});

router.patch("/read-all", async (req, res) => {
  const companyId = await resolveCompany(req, res);
  if (companyId == null) return undefined;
  return res.json(await markAllNotificationsRead(companyId, req.user.sub));
});

router.patch("/:id/read", async (req, res) => {
  const companyId = await resolveCompany(req, res);
  if (companyId == null) return undefined;
  try {
    const list = await markNotificationRead(companyId, req.user.sub, req.params.id);
    return res.json(list);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
