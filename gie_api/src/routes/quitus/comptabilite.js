/**
 * Routes GIE qui exposent les données Quitus au front GIE.
 *
 * Le navigateur appelle GIE (/api/quitus/...), jamais Quitus directement.
 * Ainsi les secrets QUITUS_EMAIL / QUITUS_PASSWORD restent côté serveur.
 */

import { Router } from "express";
import {
  authenticate,
  requireCompanyQuitusOffer,
  requireCompanyStaff,
} from "../../middleware/auth.js";
import { PLATFORM_STAFF_ROLES } from "../../constants/roles.js";
import {
  getResumeGie,
  getResumeGieTiers,
  listQuitusSocietes,
} from "../../services/quitusClient.js";

const router = Router();

/** Lecture Quitus : admin d'entreprise, ou staff plateforme (super-admin). */
function requireLecteurQuitus(req, res, next) {
  if (req.user && PLATFORM_STAFF_ROLES.includes(req.user.role)) return next();
  return requireCompanyStaff(req, res, next);
}

router.use(authenticate, requireLecteurQuitus);

/**
 * @openapi
 * /api/quitus/societes:
 *   get:
 *     tags: [Quitus]
 *     summary: Liste des sociétés Quitus (compte service)
 *     description: Accessible avant association pour permettre « Associer Quitus ».
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Sociétés visibles en lecture
 *       503:
 *         description: Variables QUITUS_* manquantes
 */
router.get("/societes", async (_req, res) => {
  try {
    const data = await listQuitusSocietes();
    return res.json(data);
  } catch (err) {
    return res.status(err.status || 502).json({
      message: err.message || "Erreur Quitus",
      ...(err.payload ? { detail: err.payload } : {}),
    });
  }
});

// Résumés comptables : offre GIE + Quitus obligatoire.
router.use(requireCompanyQuitusOffer);

/**
 * @openapi
 * /api/quitus/societes/{id}/resume-gie:
 *   get:
 *     tags: [Quitus]
 *     summary: Résumé comptable Quitus (lecture seule)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: JSON resume-gie
 *       503:
 *         description: Variables QUITUS_* manquantes
 */
router.get("/societes/:id/resume-gie", async (req, res) => {
  try {
    const data = await getResumeGie(req.params.id);
    return res.json(data);
  } catch (err) {
    return res.status(err.status || 502).json({
      message: err.message || "Erreur Quitus",
      ...(err.payload ? { detail: err.payload } : {}),
    });
  }
});

/**
 * @openapi
 * /api/quitus/societes/{id}/resume-gie-tiers:
 *   get:
 *     tags: [Quitus]
 *     summary: Clients / fournisseurs Quitus (soldes lecture seule)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: JSON resume-gie-tiers
 *       503:
 *         description: Variables QUITUS_* manquantes
 */
router.get("/societes/:id/resume-gie-tiers", async (req, res) => {
  try {
    const data = await getResumeGieTiers(req.params.id);
    return res.json(data);
  } catch (err) {
    return res.status(err.status || 502).json({
      message: err.message || "Erreur Quitus",
      ...(err.payload ? { detail: err.payload } : {}),
    });
  }
});

export default router;
