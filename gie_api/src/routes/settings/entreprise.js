import { Router } from "express";
import {
  authenticate,
  requireCompanyStaff,
  requireModuleAccess,
  requireRole,
} from "../../middleware/auth.js";
import { COMPANY_STAFF_ROLES } from "../../constants/roles.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import {
  assertCompanyActive,
  getCompanyQuitusLink,
  syncModulesFromQuitusGie,
} from "../../services/companiesService.js";
import { getQuitusGieStatus } from "../../services/quitusClient.js";
import {
  getCompanySettings,
  suggestMatriculePrefix,
  updateCompanyProfile,
  updateCompanySettings,
} from "../../services/companySettingsService.js";
import { auditFromRequest } from "../../utils/requestMeta.js";

const router = Router();

router.use(authenticate, requireCompanyStaff, requireModuleAccess("parametres", { openRead: true }));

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
 * /api/settings/entreprise:
 *   get:
 *     tags: [Paramètres entreprise]
 *     summary: Paramètres RH de l'entreprise
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Paramètres (nom, préfixe matricule, etc.)
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *   put:
 *     tags: [Paramètres entreprise]
 *     summary: Mettre à jour le préfixe matricule (le nom est réservé au super-admin)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               matriculePrefix: { type: string }
 *     responses:
 *       200:
 *         description: Paramètres mis à jour
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(
    await getCompanySettings(companyId, undefined, {
      viewer: {
        companyId: req.user?.companyId,
        companyType: req.user?.companyType,
      },
    }),
  );
});

/**
 * @openapi
 * /api/settings/entreprise/suggest-prefix:
 *   get:
 *     tags: [Paramètres entreprise]
 *     summary: Suggérer un préfixe matricule
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: companyName
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Préfixe suggéré
 */
router.get("/suggest-prefix", async (req, res) => {
  const companyName = String(req.query.companyName || "");
  return res.json({ matriculePrefix: suggestMatriculePrefix(companyName) });
});

router.put("/", requireRole(...COMPANY_STAFF_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  const body = req.body || {};

  try {
    const updated = await updateCompanySettings(companyId, {
      matriculePrefix: body.matriculePrefix,
    });
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/settings/entreprise/profile:
 *   put:
 *     tags: [Paramètres entreprise]
 *     summary: Mettre à jour le profil entreprise (adresse, contacts… ; nom réservé au super-admin)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             additionalProperties: true
 *     responses:
 *       200:
 *         description: Profil mis à jour
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.put("/profile", requireRole(...COMPANY_STAFF_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  try {
    const viewer = {
      companyId: req.user?.companyId,
      companyType: req.user?.companyType,
    };
    const updated = await updateCompanyProfile(companyId, req.body || {}, {
      viewer,
    });
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/settings/entreprise/quitus:
 *   get:
 *     tags: [Paramètres entreprise]
 *     summary: Offre Quitus et société liée
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: withQuitus, societeId, link
 *   put:
 *     tags: [Paramètres entreprise]
 *     summary: Refusé — le lien Quitus est posé automatiquement par la demande GIE + Quitus
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       403:
 *         description: Association manuelle impossible
 *   delete:
 *     tags: [Paramètres entreprise]
 *     summary: Refusé — le lien Quitus ne se retire pas depuis GIE
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       403:
 *         description: Dissociation manuelle impossible
 */
router.get("/quitus", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const link = await getCompanyQuitusLink(companyId);
    if (link.withQuitus && link.societeId && req.query.withGie !== "0") {
      try {
        link.quitusGie = await getQuitusGieStatus(link.societeId);
      } catch {
        link.quitusGie = null;
      }
    }
    return res.json(link);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

const LIEN_AUTOMATIQUE =
  "Le dossier Quitus est lié automatiquement par la demande GIE + Quitus : il ne se choisit pas ici.";

router.put("/quitus", requireRole(...COMPANY_STAFF_ROLES), (_req, res) =>
  res.status(403).json({ message: LIEN_AUTOMATIQUE }),
);

router.post("/quitus/sync-modules", requireRole(...COMPANY_STAFF_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const result = await syncModulesFromQuitusGie(
      companyId,
      await auditFromRequest(req),
    );
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/quitus", requireRole(...COMPANY_STAFF_ROLES), (_req, res) =>
  res.status(403).json({ message: LIEN_AUTOMATIQUE }),
);

export default router;
