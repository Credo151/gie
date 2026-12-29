import { Router } from "express";
import {
  authenticate,
  requireCompanyStaff,
  requireModuleAccess,
  requireRole,
} from "../../middleware/auth.js";
import {
  ACCESS_NONE,
  COMPANY_MANAGER_ROLES,
  COMPANY_USER,
} from "../../constants/roles.js";
import { getCompanyUserAccess } from "../../services/companyTeamService.js";
import { getEmployeeAdminAccess } from "../../services/employeeAccessService.js";
import {
  listMessages,
  listThreads,
  markRead,
  postMessage,
} from "../../services/projectMessagesService.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import {
  addedMemberEmployeIds,
  createProject,
  createTask,
  deleteProject,
  deleteTask,
  getProjectById,
  listProjects,
  updateProject,
  updateTask,
} from "../../services/projectsService.js";
import {
  describeProjectChange,
  describeTaskChange,
  getUnreadProjectActivity,
  markProjectActivityRead,
  notifyNewProjectMessage,
  notifyProjectActivity,
} from "../../services/projectActivityService.js";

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

const readProjets = requireModuleAccess("projets", { openRead: true });
const writeProjets = [
  requireModuleAccess("projets"),
  requireRole(...COMPANY_MANAGER_ROLES),
];

/**
 * Messagerie : tout membre du staff qui a accès au module Projets (même en
 * lecture seule) peut lire et écrire, y compris sur un projet verrouillé.
 */
async function chatAccess(req, res, next) {
  if (req.user?.role !== COMPANY_USER && req.user?.role !== "employee") return next();
  const access =
    req.user.role === "employee"
      ? req.employeeAdminAccess || (await getEmployeeAdminAccess(req.user.sub))
      : await getCompanyUserAccess(req.user.sub);
  if ((access.permissions.projets || ACCESS_NONE) !== ACCESS_NONE) return next();
  return res.status(403).json({ message: "Votre rôle ne donne pas accès aux projets" });
}

function chatRoute(handler) {
  return async (req, res) => {
    const companyId = await getCompanyId(req, res);
    if (companyId == null) return undefined;
    try {
      return res.json(await handler(req, companyId));
    } catch (err) {
      return res.status(err.status || 500).json({ message: err.message });
    }
  };
}

router.get(
  "/inbox/threads",
  chatAccess,
  chatRoute((req, companyId) => listThreads(companyId, Number(req.user.sub))),
);

router.get(
  "/:id/messages",
  chatAccess,
  chatRoute((req, companyId) =>
    listMessages(req.params.id, companyId, Number(req.user.sub), {
      afterId: req.query.after,
    }),
  ),
);

router.post(
  "/:id/messages",
  chatAccess,
  chatRoute(async (req, companyId) => {
    const message = await postMessage(req.params.id, companyId, req.user, req.body?.text);
    await notifyNewProjectMessage(companyId, req.params.id, message);
    return message;
  }),
);

router.post(
  "/:id/messages/read",
  chatAccess,
  chatRoute(async (req, companyId) => {
    const result = await markRead(req.params.id, companyId, Number(req.user.sub), req.body?.upToId);
    await markProjectActivityRead(companyId, Number(req.user.sub), req.params.id);
    return result;
  }),
);

/** Nouveautés non lues (badge du module Projets et pastilles des cartes). */
router.get(
  "/activity/unread",
  chatAccess,
  chatRoute((req, companyId) => getUnreadProjectActivity(companyId, Number(req.user.sub))),
);

router.post(
  "/:id/activity/read",
  chatAccess,
  chatRoute((req, companyId) =>
    markProjectActivityRead(companyId, Number(req.user.sub), req.params.id),
  ),
);

/**
 * @openapi
 * /api/projects:
 *   get:
 *     tags: [Projets]
 *     summary: Liste des projets
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Projets
 *   post:
 *     tags: [Projets]
 *     summary: Créer un projet
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Projet créé
 */
router.get("/", readProjets, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await listProjects(companyId));
});

router.post("/", ...writeProjets, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const project = await createProject(companyId, req.body || {});
    return res.status(201).json(project);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.get("/:id", readProjets, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  const project = await getProjectById(req.params.id, companyId);
  if (!project) return res.status(404).json({ message: "Projet introuvable" });
  return res.json(project);
});

router.patch("/:id", ...writeProjets, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const before = await getProjectById(req.params.id, companyId);
    const updated = await updateProject(req.params.id, companyId, req.body || {});
    const change = describeProjectChange(before, updated);
    if (change) {
      await notifyProjectActivity(companyId, updated.id, {
        ...change,
        actorUserId: Number(req.user.sub),
        excludeEmployeIds: addedMemberEmployeIds(before?.members, updated.members),
      });
    }
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/:id", ...writeProjets, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await deleteProject(req.params.id, companyId));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.post("/:id/tasks", ...writeProjets, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const task = await createTask(req.params.id, companyId, req.body || {});
    await notifyProjectActivity(companyId, req.params.id, {
      actorUserId: Number(req.user.sub),
      title: "Nouvelle tâche",
      body: `« ${task.title} » (priorité ${task.priority})`,
    });
    return res.status(201).json(task);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.patch("/:projectId/tasks/:taskId", ...writeProjets, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const project = await getProjectById(req.params.projectId, companyId);
    const before = project?.tasks?.find((t) => Number(t.id) === Number(req.params.taskId));
    const updated = await updateTask(req.params.taskId, companyId, req.body || {});
    const change = describeTaskChange(project, before, updated);
    if (change) {
      await notifyProjectActivity(companyId, updated.projectId, {
        ...change,
        actorUserId: Number(req.user.sub),
      });
    }
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/:projectId/tasks/:taskId", ...writeProjets, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const project = await getProjectById(req.params.projectId, companyId);
    const task = project?.tasks?.find((t) => Number(t.id) === Number(req.params.taskId));
    const result = await deleteTask(req.params.taskId, companyId);
    if (task) {
      await notifyProjectActivity(companyId, task.projectId, {
        actorUserId: Number(req.user.sub),
        title: "Tâche supprimée",
        body: `« ${task.title} »`,
      });
    }
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
