import { Router } from "express";
import { authenticate, companyActionsFor, requireCompanyStaff } from "../middleware/auth.js";
import { EMPLOYEE } from "../constants/roles.js";
import { requireResolvedCompanyId } from "../utils/companyScope.js";
import { assertCompanyActive, getEnabledModuleKeys } from "../services/companiesService.js";
import { getCompanyUserAccess } from "../services/companyTeamService.js";
import { ACCESS_NONE, COMPANY_USER } from "../constants/roles.js";
import {
  getCompanyDashboardResume,
  getCompanyDashboardStats,
} from "../services/dashboardService.js";

const router = Router();

router.use(authenticate, requireCompanyStaff, (req, res, next) => {
  if (req.user?.role === EMPLOYEE) {
    return res.status(403).json({ message: "Le tableau de bord n'est pas ouvert aux employés" });
  }
  return next();
});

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

/**
 * @openapi
 * /api/dashboard/stats:
 *   get:
 *     tags: [Dashboard]
 *     summary: Statistiques du tableau de bord général
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Liste de cartes stats
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/stats", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await getCompanyDashboardStats(companyId));
});

/**
 * @openapi
 * /api/dashboard/resume:
 *   get:
 *     tags: [Dashboard]
 *     summary: Résumé de l'entreprise (cartes, graphiques, points à traiter)
 *     description: CRM, ressources humaines, projets et chiffre d'affaires de l'année.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Cartes, graphiques et liste « à traiter »
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/resume", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  const countryCodes = String(req.headers["x-scope-countries"] || "")
    .split(",")
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);
  const motherRaw = String(req.headers["x-mother-id"] || "").trim();
  const motherId = motherRaw ? motherRaw : null;
  return res.json(
    await getCompanyDashboardResume(companyId, new Date(), {
      countryCodes,
      motherId,
      modules: await visibleModules(req.user),
      actions: await companyActionsFor(req.user),
    }),
  );
});

/** Modules activés pour l'entreprise du compte, limités aux droits du rôle d'un gestionnaire. */
async function visibleModules(user) {
  const enabled = await getEnabledModuleKeys(user.companyId);
  if (user.role !== COMPANY_USER) return enabled;
  const { permissions } = await getCompanyUserAccess(user.sub);
  return enabled.filter((key) => (permissions[key] || ACCESS_NONE) !== ACCESS_NONE);
}

export default router;
