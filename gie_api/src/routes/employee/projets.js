import { Router } from "express";
import { authenticate, requireEmployee } from "../../middleware/auth.js";
import { getEnabledModuleKeys } from "../../services/companiesService.js";
import {
  getProjectForEmploye,
  listProjectsForEmploye,
  updateTaskProgressForEmploye,
} from "../../services/projectsService.js";
import {
  listMessages,
  listThreads,
  markRead,
  postMessage,
} from "../../services/projectMessagesService.js";
import {
  describeTaskChange,
  getUnreadProjectActivity,
  markProjectActivityRead,
  notifyNewProjectMessage,
  notifyProjectActivity,
} from "../../services/projectActivityService.js";
import { resolveEmployeeContext } from "./context.js";

const router = Router();

router.use(authenticate, requireEmployee);

/** Contexte employé + module Projets actif pour l'entreprise. */
async function projetsContext(req, res) {
  const ctx = await resolveEmployeeContext(req, res);
  if (!ctx) return null;
  const modules = await getEnabledModuleKeys(ctx.companyId);
  if (!modules.includes("projets")) {
    res.status(403).json({ message: "Le module Projets n’est pas activé pour votre entreprise" });
    return null;
  }
  return ctx;
}

function route(handler) {
  return async (req, res) => {
    const ctx = await projetsContext(req, res);
    if (!ctx) return undefined;
    try {
      return res.json(await handler(req, ctx));
    } catch (err) {
      return res.status(err.status || 500).json({ message: err.message });
    }
  };
}

/**
 * @openapi
 * /api/employee/projets:
 *   get:
 *     tags: [Mes projets]
 *     summary: Projets dont je suis membre
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Projets avec mon rôle et l'avancement des tâches
 */
router.get(
  "/",
  route(async (req, ctx) => {
    const [projects, activity] = await Promise.all([
      listProjectsForEmploye(ctx.companyId, ctx.employeeId),
      getUnreadProjectActivity(ctx.companyId, Number(req.user.sub)),
    ]);
    return projects.map((p) => ({ ...p, unread: activity.byProject[p.id] || 0 }));
  }),
);

/** Boîte de réception : les fils de mes projets uniquement. */
router.get(
  "/inbox/threads",
  route(async (req, ctx) => {
    const mine = await listProjectsForEmploye(ctx.companyId, ctx.employeeId);
    const ids = new Set(mine.map((p) => Number(p.id)));
    const threads = await listThreads(ctx.companyId, Number(req.user.sub));
    return threads.filter((t) => ids.has(Number(t.id)));
  }),
);

/** Nouveautés non lues sur mes projets (badge « Mes projets »). */
router.get(
  "/activity/unread",
  route((req, ctx) => getUnreadProjectActivity(ctx.companyId, Number(req.user.sub))),
);

router.post(
  "/:id/activity/read",
  route(async (req, ctx) => {
    await getProjectForEmploye(req.params.id, ctx.companyId, ctx.employeeId);
    return markProjectActivityRead(ctx.companyId, Number(req.user.sub), req.params.id);
  }),
);

/**
 * @openapi
 * /api/employee/projets/{id}:
 *   get:
 *     tags: [Mes projets]
 *     summary: Détail d'un de mes projets (tâches comprises)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Projet
 *       404:
 *         description: Projet introuvable ou je n'en suis pas membre
 */
router.get(
  "/:id",
  route((req, ctx) => getProjectForEmploye(req.params.id, ctx.companyId, ctx.employeeId)),
);

/**
 * @openapi
 * /api/employee/projets/{id}/tasks/{taskId}:
 *   patch:
 *     tags: [Mes projets]
 *     summary: Faire avancer une tâche (colonne ou case de check-list)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               columnKey: { type: string, enum: [todo, doing, done] }
 *               checklistIndex: { type: integer }
 *               done: { type: boolean }
 */
router.patch(
  "/:id/tasks/:taskId",
  route(async (req, ctx) => {
    const project = await getProjectForEmploye(req.params.id, ctx.companyId, ctx.employeeId);
    const before = project.tasks.find((t) => Number(t.id) === Number(req.params.taskId));
    const updated = await updateTaskProgressForEmploye(
      req.params.id,
      req.params.taskId,
      ctx.companyId,
      ctx.employeeId,
      req.body || {},
    );
    const change = describeTaskChange(project, before, updated);
    if (change) {
      await notifyProjectActivity(ctx.companyId, project.id, {
        ...change,
        actorUserId: Number(req.user.sub),
      });
    }
    return updated;
  }),
);

router.get(
  "/:id/messages",
  route(async (req, ctx) => {
    await getProjectForEmploye(req.params.id, ctx.companyId, ctx.employeeId);
    return listMessages(req.params.id, ctx.companyId, Number(req.user.sub), {
      afterId: req.query.after,
    });
  }),
);

router.post(
  "/:id/messages",
  route(async (req, ctx) => {
    await getProjectForEmploye(req.params.id, ctx.companyId, ctx.employeeId);
    const message = await postMessage(req.params.id, ctx.companyId, req.user, req.body?.text);
    await notifyNewProjectMessage(ctx.companyId, req.params.id, message);
    return message;
  }),
);

router.post(
  "/:id/messages/read",
  route(async (req, ctx) => {
    await getProjectForEmploye(req.params.id, ctx.companyId, ctx.employeeId);
    const result = await markRead(req.params.id, ctx.companyId, Number(req.user.sub), req.body?.upToId);
    await markProjectActivityRead(ctx.companyId, Number(req.user.sub), req.params.id);
    return result;
  }),
);

export default router;
