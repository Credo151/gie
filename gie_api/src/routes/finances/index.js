/**
 * Module Finance (offre GIE + Quitus).
 * Expose le résumé comptable lié à la société Quitus de l'entreprise.
 */
import { Router } from "express";
import {
  authenticate,
  requireCompanyStaff,
  requireEnabledCompanyModule,
  requireModuleAccess,
} from "../../middleware/auth.js";
import { PLATFORM_STAFF_ROLES } from "../../constants/roles.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import {
  assertCompanyActive,
  getCompanyQuitusLink,
} from "../../services/companiesService.js";
import {
  getResumeGie,
  getResumeGieTiers,
} from "../../services/quitusClient.js";

const router = Router();

function requireLecteurFinance(req, res, next) {
  if (req.user && PLATFORM_STAFF_ROLES.includes(req.user.role)) return next();
  return requireCompanyStaff(req, res, next);
}

router.use(
  authenticate,
  requireLecteurFinance,
  requireEnabledCompanyModule("finances"),
  requireModuleAccess("finances", { openRead: true }),
);

async function getCompanyId(req, res) {
  try {
    if (req.user && PLATFORM_STAFF_ROLES.includes(req.user.role)) {
      const fromQuery = Number(req.query.companyId);
      if (!fromQuery) {
        res.status(400).json({ message: "companyId requis pour le staff plateforme" });
        return null;
      }
      await assertCompanyActive(fromQuery);
      return fromQuery;
    }
    const companyId = await requireResolvedCompanyId(req);
    await assertCompanyActive(companyId);
    return companyId;
  } catch (err) {
    res.status(err.status || 400).json({ message: err.message });
    return null;
  }
}

async function resolveSocieteId(companyId, req) {
  const explicit = String(req.query.societeId || req.params.societeId || "").trim();
  if (explicit) return explicit;
  const link = await getCompanyQuitusLink(companyId);
  if (!link.withQuitus) {
    const err = new Error("Offre GIE + Quitus requise");
    err.status = 403;
    throw err;
  }
  if (!link.societeId) {
    const err = new Error(
      "Aucune société Quitus liée. Associez-en une dans Paramètres → Quitus.",
    );
    err.status = 409;
    throw err;
  }
  return link.societeId;
}

/**
 * @openapi
 * /api/finances/resume:
 *   get:
 *     tags: [Finance]
 *     summary: Résumé comptable Quitus de l'entreprise liée
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: societeId
 *         schema: { type: string }
 *         description: Optionnel — sinon société liée à l'entreprise
 *     responses:
 *       200:
 *         description: JSON resume-gie
 *       409:
 *         description: Société Quitus non liée
 */
router.get("/resume", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const societeId = await resolveSocieteId(companyId, req);
    const data = await getResumeGie(societeId);
    return res.json({ societeId, ...data });
  } catch (err) {
    return res.status(err.status || 502).json({
      message: err.message || "Erreur Finance / Quitus",
      ...(err.payload ? { detail: err.payload } : {}),
    });
  }
});

/**
 * @openapi
 * /api/finances/tiers:
 *   get:
 *     tags: [Finance]
 *     summary: Clients / fournisseurs Quitus (soldes)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: JSON resume-gie-tiers
 */
router.get("/tiers", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const societeId = await resolveSocieteId(companyId, req);
    const data = await getResumeGieTiers(societeId);
    return res.json({ societeId, ...data });
  } catch (err) {
    return res.status(err.status || 502).json({
      message: err.message || "Erreur Finance / Quitus",
      ...(err.payload ? { detail: err.payload } : {}),
    });
  }
});

/**
 * @openapi
 * /api/finances/lien:
 *   get:
 *     tags: [Finance]
 *     summary: Lien Quitus de l'entreprise (société liée)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: withQuitus, societeId, link
 */
router.get("/lien", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await getCompanyQuitusLink(companyId));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
