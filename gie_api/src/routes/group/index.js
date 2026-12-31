import { Router } from "express";
import { authenticate, requireCompanyStaff } from "../../middleware/auth.js";
import { requireGroupViewer, requireHoldingAdmin, requireSiegeAdmin } from "../../middleware/groupAuth.js";
import {
  getAppointmentByUserId,
  holdingIdForCompany,
  isPdg,
  isSecondaryAdmin,
  listAccessibleCompanyIds,
} from "../../services/groupAppointmentService.js";
import { getCompanyRecord } from "../../services/companiesService.js";
import { MOTHER } from "../../constants/companyTypes.js";
import { isHoldingAdmin, isSiegeAdmin } from "../../utils/companyScope.js";
import {
  aggregateSubsidiaryStats,
  createSubsidiaryForHolding,
  getGroupOverview,
  listHoldingMothers,
  deleteSubsidiaryForHolding,
  getSubsidiaryDeletionImpact,
  getSubsidiaryDetail,
  requestSubsidiaryQuitus,
  resendSubsidiaryCredentials,
  syncSubsidiariesFromHolding,
  updateSubsidiaryModules,
  updateSubsidiaryProfile,
  updateSubsidiaryStatus,
} from "../../services/groupService.js";
import { auditFromRequest } from "../../utils/requestMeta.js";

const router = Router();

router.use(authenticate, requireCompanyStaff, requireGroupViewer);

async function overviewRootId(req) {
  const home = await getCompanyRecord(req.user.companyId);
  const appointment = await getAppointmentByUserId(req.user.sub);
  if (home?.company_type === MOTHER && !appointment) return home.id;
  return (await holdingIdForCompany(req.user.companyId)) || req.user.companyId;
}

function mothersForScope(overview, subsidiaries, allowed, appointment) {
  const motherIds = new Set(
    subsidiaries
      .map((item) => Number(item.motherId))
      .filter((id) => Number.isFinite(id) && id > 0),
  );
  const mothers = (overview.mothers || []).filter(
    (item) => allowed.has(Number(item.id)) || motherIds.has(Number(item.id)),
  );
  if (!appointment) return mothers;
  // Le sélecteur a besoin du nom de la mère, pas de ses effectifs ni de sa facturation.
  return mothers.map((mother) => ({
    id: mother.id,
    name: mother.name,
    country: mother.country || "",
    companyType: mother.companyType,
    status: mother.status,
  }));
}

async function overviewFor(req) {
  const overview = await getGroupOverview(await overviewRootId(req));
  const allowed = new Set(await listAccessibleCompanyIds(req.user));
  const subsidiaries = (overview.subsidiaries || []).filter((item) => allowed.has(Number(item.id)));
  const appointment = await getAppointmentByUserId(req.user.sub);
  const mothers = mothersForScope(overview, subsidiaries, allowed, appointment);
  const stats = await aggregateSubsidiaryStats(subsidiaries.map((item) => item.id));
  const seesBilling =
    (await isPdg(req.user)) ||
    (await isSecondaryAdmin(req.user)) ||
    ((await isHoldingAdmin(req.user)) && !appointment);
  return {
    ...overview,
    subsidiaries,
    mothers,
    summary: {
      ...overview.summary,
      ...stats,
      subsidiariesTotal: subsidiaries.length,
      subsidiariesActive: subsidiaries.filter((item) => item.status === "active").length,
      mothersTotal: mothers.length,
    },
    billing: seesBilling ? overview.billing : null,
  };
}

/**
 * @openapi
 * /api/group/overview:
 *   get:
 *     tags: [Groupe]
 *     summary: Vue consolidée du siège et de ses filiales
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Statistiques agrégées et liste des filiales
 *       403:
 *         description: Réservé aux administrateurs de siège (holding)
 */
router.get("/overview", async (req, res) => {
  try {
    return res.json(await overviewFor(req));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.get("/mothers", async (req, res) => {
  try {
    const holdingId = (await holdingIdForCompany(req.user.companyId)) || req.user.companyId;
    const mothers = await listHoldingMothers(holdingId);
    const allowed = new Set(await listAccessibleCompanyIds(req.user));
    const overview = await getGroupOverview(await overviewRootId(req));
    const subsidiaries = (overview.subsidiaries || []).filter((item) =>
      allowed.has(Number(item.id)),
    );
    const motherIds = new Set(
      subsidiaries
        .map((item) => Number(item.motherId))
        .filter((id) => Number.isFinite(id) && id > 0),
    );
    return res.json(
      mothers.filter(
        (mother) => allowed.has(Number(mother.id)) || motherIds.has(Number(mother.id)),
      ),
    );
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/group/subsidiaries:
 *   get:
 *     tags: [Groupe]
 *     summary: Liste des filiales du siège
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Filiales rattachées
 *   post:
 *     tags: [Groupe]
 *     summary: Créer une filiale rattachée au siège
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, adminEmail]
 *             properties:
 *               name: { type: string }
 *               country: { type: string }
 *               adminEmail: { type: string }
 *               adminFullName: { type: string }
 *               modules:
 *                 type: array
 *                 items: { type: string }
 *     responses:
 *       201:
 *         description: Filiale créée avec compte administrateur
 */
router.get("/subsidiaries", async (req, res) => {
  try {
    const overview = await overviewFor(req);
    return res.json(overview.subsidiaries);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.post("/subsidiaries", requireHoldingAdmin, async (req, res) => {
  try {
    const result = await createSubsidiaryForHolding(
      req.user.companyId,
      req.body || {},
      await auditFromRequest(req),
    );
    return res.status(201).json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.get("/subsidiaries/:id", async (req, res) => {
  try {
    const allowed = await listAccessibleCompanyIds(req.user);
    if (!allowed.includes(Number(req.params.id))) {
      return res.status(403).json({ message: "Cette entreprise est hors de votre périmètre" });
    }
    const holdingId = (await holdingIdForCompany(req.user.companyId)) || req.user.companyId;
    return res.json(await getSubsidiaryDetail(holdingId, req.params.id));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.patch("/subsidiaries/:id", requireHoldingAdmin, async (req, res) => {
  const ownCompany = Number(req.params.id) === Number(req.user.companyId);
  if (!ownCompany && !(await isSiegeAdmin(req.user))) {
    return res.status(403).json({
      message: "Seul l'administrateur du siège peut modifier une entreprise du groupe",
    });
  }
  try {
    const updated = await updateSubsidiaryProfile(
      req.user.companyId,
      req.params.id,
      req.body || {},
      await auditFromRequest(req),
    );
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.patch("/subsidiaries/:id/status", requireSiegeAdmin, async (req, res) => {
  const status = req.body?.status;
  if (!status) {
    return res.status(400).json({ message: "Le statut est requis" });
  }

  try {
    const updated = await updateSubsidiaryStatus(
      req.user.companyId,
      req.params.id,
      status,
    );
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/group/subsidiaries/{id}/quitus-request:
 *   post:
 *     tags: [Groupe]
 *     summary: Envoyer / relancer la demande de création de la société Quitus d'une mère ou filiale
 *     security:
 *       - bearerAuth: []
 */
router.post("/subsidiaries/:id/quitus-request", requireSiegeAdmin, async (req, res) => {
  try {
    const result = await requestSubsidiaryQuitus(
      req.user.companyId,
      req.params.id,
      await auditFromRequest(req),
      { reactiver: req.body?.reactiver === true },
    );
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/group/subsidiaries/{id}/resend-credentials:
 *   post:
 *     tags: [Groupe]
 *     summary: Renvoyer l'e-mail d'accès de l'administrateur d'une mère ou filiale
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     responses:
 *       200:
 *         description: "{ email, emailSent, emailSimulated, emailError }"
 *       409:
 *         description: Compte désactivé ou mot de passe déjà défini
 */
router.post("/subsidiaries/:id/resend-credentials", requireSiegeAdmin, async (req, res) => {
  try {
    return res.json(
      await resendSubsidiaryCredentials(
        req.user.companyId,
        req.params.id,
        await auditFromRequest(req),
      ),
    );
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/** Nombre d'entités rattachées qui seront supprimées avec celle-ci (message de confirmation). */
router.get("/subsidiaries/:id/deletion-impact", requireSiegeAdmin, async (req, res) => {
  try {
    return res.json(
      await getSubsidiaryDeletionImpact(req.user.companyId, req.params.id),
    );
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/subsidiaries/:id", requireSiegeAdmin, async (req, res) => {
  try {
    const { assertPdg } = await import("../../services/groupAppointmentService.js");
    await assertPdg(req.user, "Seul le PDG peut supprimer une entreprise mère ou une filiale");
    const result = await deleteSubsidiaryForHolding(
      req.user.companyId,
      req.params.id,
      await auditFromRequest(req),
    );
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/group/subsidiaries/{id}/modules:
 *   put:
 *     tags: [Groupe]
 *     summary: Activer / suspendre les modules d'une filiale (plafond = siège)
 *     security:
 *       - bearerAuth: []
 */
router.put("/subsidiaries/:id/modules", requireSiegeAdmin, async (req, res) => {
  try {
    const { assertPdg } = await import("../../services/groupAppointmentService.js");
    await assertPdg(req.user, "Seul le PDG peut changer les modules souscrits du groupe");
    const updated = await updateSubsidiaryModules(
      req.user.companyId,
      req.params.id,
      req.body?.modules,
      await auditFromRequest(req),
    );
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/group/sync-subsidiaries:
 *   post:
 *     tags: [Groupe]
 *     summary: Synchroniser offre Quitus + modules des filiales depuis le siège
 *     security:
 *       - bearerAuth: []
 */
router.post("/sync-subsidiaries", requireHoldingAdmin, async (req, res) => {
  try {
    const { assertPdg } = await import("../../services/groupAppointmentService.js");
    await assertPdg(req.user, "Seul le PDG peut changer l'offre du groupe");
    const result = await syncSubsidiariesFromHolding(
      req.user.companyId,
      await auditFromRequest(req),
    );
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
