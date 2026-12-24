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
import { getCompanyQuitusLink } from "../../services/companiesService.js";
import {
  getQuitusExercices,
  getResumeGie,
  getResumeGieTiers,
  listQuitusSocietes,
} from "../../services/quitusClient.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";

const router = Router();

/** Lecture Quitus : admin d'entreprise, ou staff plateforme (super-admin). */
function requireLecteurQuitus(req, res, next) {
  if (req.user && PLATFORM_STAFF_ROLES.includes(req.user.role)) return next();
  return requireCompanyStaff(req, res, next);
}

router.use(authenticate, requireLecteurQuitus);

/** Société Quitus liée à l'entreprise de la requête, ou null (GIE seul, pas encore liée, pas d'entreprise). */
async function societeQuitusLiee(req) {
  let companyId;
  try {
    companyId = await requireResolvedCompanyId(req);
  } catch {
    return null;
  }
  const lien = await getCompanyQuitusLink(companyId).catch(() => null);
  return lien?.withQuitus && lien.societeId ? String(lien.societeId) : null;
}

async function exigerSocieteLiee(req, res, next) {
  const liee = await societeQuitusLiee(req);
  if (!liee || liee !== String(req.params.id)) {
    return res.status(403).json({
      message: "Ce dossier Quitus n'est pas lié à votre entreprise",
    });
  }
  return next();
}

/**
 * @openapi
 * /api/quitus/societes:
 *   get:
 *     tags: [Quitus]
 *     summary: Société Quitus liée à l'entreprise connectée
 *     description: Zéro ou une société. Jamais celles des autres entreprises, même pour le staff plateforme.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Liste vide, ou la seule société liée
 *       503:
 *         description: Variables QUITUS_* manquantes
 */
router.get("/societes", async (req, res) => {
  try {
    const liee = await societeQuitusLiee(req);
    if (!liee) return res.json([]);
    const data = await listQuitusSocietes();
    const liste = Array.isArray(data) ? data : data?.items || data?.societes || [];
    return res.json(liste.filter((s) => String(s?.id ?? "") === liee));
  } catch (err) {
    return envoyerErreurQuitus(res, err);
  }
});

// Résumés comptables : offre GIE + Quitus obligatoire.
router.use(requireCompanyQuitusOffer);

function envoyerErreurQuitus(res, err) {
  return res.status(err.status || 502).json({
    message: err.message || "Erreur Quitus",
    ...(err.payload ? { detail: err.payload } : {}),
  });
}

/**
 * @openapi
 * /api/quitus/societes/{id}/exercices:
 *   get:
 *     tags: [Quitus]
 *     summary: Exercices comptables du dossier Quitus lié (ouverts et clôturés)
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
 *         description: Liste { id, label, starts_on, ends_on, status }, la plus récente en premier
 */
router.get("/societes/:id/exercices", exigerSocieteLiee, async (req, res) => {
  try {
    const data = await getQuitusExercices(req.params.id);
    const liste = Array.isArray(data) ? data : [];
    return res.json(
      liste
        .map(({ id, label, starts_on, ends_on, status }) => ({ id, label, starts_on, ends_on, status }))
        .sort((a, b) => String(b.starts_on).localeCompare(String(a.starts_on))),
    );
  } catch (err) {
    return envoyerErreurQuitus(res, err);
  }
});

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
 *       - in: query
 *         name: exerciceId
 *         required: false
 *         schema:
 *           type: string
 *         description: Exercice Quitus ; absent = exercice en cours
 *     responses:
 *       200:
 *         description: JSON resume-gie
 *       503:
 *         description: Variables QUITUS_* manquantes
 */
router.get("/societes/:id/resume-gie", exigerSocieteLiee, async (req, res) => {
  try {
    return res.json(await getResumeGie(req.params.id, req.query.exerciceId));
  } catch (err) {
    return envoyerErreurQuitus(res, err);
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
 *       - in: query
 *         name: exerciceId
 *         required: false
 *         schema:
 *           type: string
 *         description: Exercice Quitus ; absent = exercice en cours
 *     responses:
 *       200:
 *         description: JSON resume-gie-tiers
 *       503:
 *         description: Variables QUITUS_* manquantes
 */
router.get("/societes/:id/resume-gie-tiers", exigerSocieteLiee, async (req, res) => {
  try {
    return res.json(await getResumeGieTiers(req.params.id, req.query.exerciceId));
  } catch (err) {
    return envoyerErreurQuitus(res, err);
  }
});

export default router;
