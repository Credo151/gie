import { Router } from "express";
import { authenticate, requireCompanyStaff } from "../../middleware/auth.js";
import { COMPANY_ADMIN_ROLES } from "../../constants/roles.js";
import { HOLDING, STANDALONE } from "../../constants/companyTypes.js";
import { assertCompanyActive, getCompanyRecord } from "../../services/companiesService.js";
import { isSiegeAdmin, requireResolvedCompanyId } from "../../utils/companyScope.js";
import {
  createCompanyRole,
  createCompanyUser,
  createCustomPermission,
  deleteCompanyRole,
  deleteCompanyUser,
  deleteCustomPermission,
  getAssignableModules,
  getDictionary,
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

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

async function appointmentOf(user) {
  const { getAppointmentByUserId } = await import("../../services/groupAppointmentService.js");
  return getAppointmentByUserId(user?.sub || user?.id);
}

/** Admin d'entreprise, admin secondaire, ou toute nomination de groupe. */
async function canOpenTeam(user) {
  if (COMPANY_ADMIN_ROLES.includes(user?.role)) return true;
  return Boolean(await appointmentOf(user));
}

/**
 * Écriture des rôles et du dictionnaire : siège, admin secondaire,
 * ou administrateur d'une entreprise autonome sur son propre compte.
 */
async function canWriteRoles(user, companyId) {
  if (await isSiegeAdmin(user)) return true;
  if (!COMPANY_ADMIN_ROLES.includes(user?.role)) return false;
  if (Number(companyId) !== Number(user.companyId)) return false;
  const company = await getCompanyRecord(user.companyId);
  const type = company?.company_type || STANDALONE;
  return type === HOLDING || type === STANDALONE;
}

/**
 * Gestion des gestionnaires : dictionnaire et rôles en lecture pour les
 * nominations, mères et filiales ; comptes utilisateurs modifiables pour
 * créer des accès et déléguer. L'entreprise affichée suit `x-company-id`.
 */
function teamRouter({ write = "users" } = {}) {
  const router = Router();
  router.use(authenticate, requireCompanyStaff);
  router.use(async (req, res, next) => {
    if (await canOpenTeam(req.user)) return next();
    return res.status(403).json({ message: "Accès refusé" });
  });
  router.use(async (req, res, next) => {
    try {
      const companyId = await requireResolvedCompanyId(req);
      await assertCompanyActive(companyId);
      req.companyId = companyId;
      if (WRITE_METHODS.has(req.method)) {
        const allowed =
          write === "roles"
            ? await canWriteRoles(req.user, companyId)
            : await canOpenTeam(req.user);
        if (!allowed) {
          return res.status(403).json({
            message:
              write === "roles"
                ? "Les rôles et le dictionnaire sont en lecture seule pour ce compte."
                : "Accès refusé",
          });
        }
      }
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

export const rolesRouter = teamRouter({ write: "roles" });

rolesRouter.get("/", handle(async (req, res) => {
  res.json({
    roles: await listCompanyRoles(req.companyId),
    modules: await getAssignableModules(req.companyId),
    customPermissions: await listCustomPermissions(req.companyId),
    ...(await getDictionary(req.companyId)),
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

export const usersRouter = teamRouter({ write: "users" });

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
