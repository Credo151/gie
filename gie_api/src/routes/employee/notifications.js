import { Router } from "express";
import { authenticate, requireEmployee } from "../../middleware/auth.js";
import {
  listNotificationsForUser,
  markAllNotificationsRead,
  markNotificationRead,
} from "../../services/employeeNotificationsService.js";
import { resolveEmployeeCompanyId } from "./context.js";

const router = Router();

router.use(authenticate, requireEmployee);

router.get("/", async (req, res) => {
  const companyId = await resolveEmployeeCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await listNotificationsForUser(companyId, req.user.sub));
});

router.patch("/read-all", async (req, res) => {
  const companyId = await resolveEmployeeCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await markAllNotificationsRead(companyId, req.user.sub));
});

router.patch("/:id/read", async (req, res) => {
  const companyId = await resolveEmployeeCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const list = await markNotificationRead(companyId, req.user.sub, req.params.id);
    return res.json(list);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
