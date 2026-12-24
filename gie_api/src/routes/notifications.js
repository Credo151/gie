import { Router } from "express";
import { COMPANY_STAFF_ROLES, EMPLOYEE, PLATFORM_STAFF_ROLES } from "../constants/roles.js";
import { authenticate } from "../middleware/auth.js";
import { assertCompanyActive } from "../services/companiesService.js";
import {
  listNotificationsForUser,
  markAllNotificationsRead,
  markNotificationRead,
} from "../services/employeeNotificationsService.js";
import {
  listUserNotifications,
  markAllUserNotificationsRead,
  markUserNotificationRead,
} from "../services/adminNotificationsService.js";

const router = Router();

router.use(authenticate);

function isPlatformUser(req) {
  return PLATFORM_STAFF_ROLES.includes(req.user?.role);
}

function assertMember(req, res) {
  const role = req.user?.role;
  const allowed = role === EMPLOYEE || COMPANY_STAFF_ROLES.includes(role);
  if (!allowed || !req.user?.companyId) {
    res.status(403).json({ message: "Accès refusé" });
    return false;
  }
  return true;
}

async function resolveCompany(req, res) {
  try {
    const companyId = Number(req.user.companyId);
    await assertCompanyActive(companyId);
    return companyId;
  } catch (err) {
    res.status(err.status || 400).json({ message: err.message });
    return null;
  }
}

router.get("/", async (req, res) => {
  if (isPlatformUser(req)) {
    return res.json(await listUserNotifications(req.user.sub));
  }
  if (!assertMember(req, res)) return undefined;
  const companyId = await resolveCompany(req, res);
  if (companyId == null) return undefined;
  return res.json(await listNotificationsForUser(companyId, req.user.sub));
});

router.patch("/read-all", async (req, res) => {
  if (isPlatformUser(req)) {
    return res.json(await markAllUserNotificationsRead(req.user.sub));
  }
  if (!assertMember(req, res)) return undefined;
  const companyId = await resolveCompany(req, res);
  if (companyId == null) return undefined;
  return res.json(await markAllNotificationsRead(companyId, req.user.sub));
});

router.patch("/:id/read", async (req, res) => {
  try {
    if (isPlatformUser(req)) {
      return res.json(await markUserNotificationRead(req.user.sub, req.params.id));
    }
    if (!assertMember(req, res)) return undefined;
    const companyId = await resolveCompany(req, res);
    if (companyId == null) return undefined;
    const list = await markNotificationRead(companyId, req.user.sub, req.params.id);
    return res.json(list);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
