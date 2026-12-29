import { Router } from "express";
import { authenticate, requireCompanyStaff } from "../../middleware/auth.js";
import { COMPANY_ADMIN_ROLES } from "../../constants/roles.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import {
  createCompanyRole,
  createCompanyUser,
  createCustomPermission,
  deleteCompanyRole,
  deleteCompanyUser,
  deleteCustomPermission,
  getAssignableModules,
  getPermissionCatalog,
  listCompanyRoles,
  listCustomPermissions,
  savePermissionCatalog,
  listCompanyUsers,
  resetCompanyUserPassword,
  setCompanyUserStatus,
  updateCompanyRole,
  updateCompanyUser,
} from "../../services/companyTeamService.js";
import { auditFromRequest } from "../../utils/requestMeta.js";

/**
 * Gestion des gestionnaires de l'entreprise (rôles + comptes), réservée à son administrateur.
 * Toujours limitée à l'entreprise du compte connecté (pas de contexte filiale).
 */
function teamRouter() {
  const router = Router();
  router.use(authenticate, requireCompanyStaff);
  router.use(async (req, res, next) => {
    if (COMPANY_ADMIN_ROLES.includes(req.user.role)) return next();
    const { isSecondaryAdmin } = await import("../../services/groupAppointmentService.js");
    if (await isSecondaryAdmin(req.user)) return next();
    return res.status(403).json({ message: "Accès refusé" });
  });
  router.use(async (req, res, next) => {
    try {
      await assertCompanyActive(req.user.companyId);
      req.companyId = Number(req.user.companyId);
      return next();
    } catch (err) {
      return res.status(err.status || 403).json({ message: err.message });
    }
  });
  return router;
}

function handle(fn) {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      res.status(err.status || 500).json({ message: err.message });
    }
  };
}

export const rolesRouter = teamRouter();

rolesRouter.get("/", handle(async (req, res) => {
  res.json({
    roles: await listCompanyRoles(req.companyId),
    modules: await getAssignableModules(req.companyId),
    customPermissions: await listCustomPermissions(req.companyId),
    permissionCatalog: await getPermissionCatalog(req.companyId),
  });
}));

rolesRouter.put("/catalog", handle(async (req, res) => {
  res.json({
    permissionCatalog: await savePermissionCatalog(
      req.companyId,
      req.body,
      await auditFromRequest(req),
    ),
  });
}));

rolesRouter.post("/permissions", handle(async (req, res) => {
  res
    .status(201)
    .json(await createCustomPermission(req.companyId, req.body, await auditFromRequest(req)));
}));

rolesRouter.delete("/permissions/:id", handle(async (req, res) => {
  await deleteCustomPermission(req.companyId, req.params.id, await auditFromRequest(req));
  res.status(204).end();
}));

rolesRouter.post("/", handle(async (req, res) => {
  res.status(201).json(await createCompanyRole(req.companyId, req.body, await auditFromRequest(req)));
}));

rolesRouter.put("/:id", handle(async (req, res) => {
  res.json(await updateCompanyRole(req.companyId, req.params.id, req.body, await auditFromRequest(req)));
}));

rolesRouter.delete("/:id", handle(async (req, res) => {
  await deleteCompanyRole(req.companyId, req.params.id, await auditFromRequest(req));
  res.status(204).end();
}));

export const usersRouter = teamRouter();

usersRouter.get("/", handle(async (req, res) => {
  res.json(await listCompanyUsers(req.companyId));
}));

usersRouter.post("/", handle(async (req, res) => {
  res.status(201).json(await createCompanyUser(req.companyId, req.body, await auditFromRequest(req)));
}));

usersRouter.patch("/:id", handle(async (req, res) => {
  res.json(await updateCompanyUser(req.companyId, req.params.id, req.body, await auditFromRequest(req)));
}));

usersRouter.patch("/:id/status", handle(async (req, res) => {
  res.json(
    await setCompanyUserStatus(req.companyId, req.params.id, req.body?.status, await auditFromRequest(req)),
  );
}));

usersRouter.post("/:id/reset-password", handle(async (req, res) => {
  res.json(await resetCompanyUserPassword(req.companyId, req.params.id, await auditFromRequest(req)));
}));

usersRouter.delete("/:id", handle(async (req, res) => {
  await deleteCompanyUser(req.companyId, req.params.id, await auditFromRequest(req));
  res.status(204).end();
}));
