import { Router } from "express";
import {
  authenticate,
  requireCompanyStaff,
  requireModuleAccess,
  requireRole,
} from "../../middleware/auth.js";
import { COMPANY_ADMIN_ROLES, COMPANY_STAFF_ROLES } from "../../constants/roles.js";
import { requestEmployeeCountChange } from "../../services/employeeCountService.js";
import {
  assertCanWriteCompanySettings,
  isHoldingAdmin,
  requireResolvedCompanyId,
} from "../../utils/companyScope.js";
import { many, one } from "../../db/client.js";
import { getGroupOverview } from "../../services/groupService.js";
import {
  assertCompanyActive,
  getCompanyById,
  getCompanyQuitusLink,
  syncModulesFromQuitusGie,
} from "../../services/companiesService.js";
import { getQuitusGieStatus } from "../../services/quitusClient.js";
import {
  creerDemandeModules,
  lireEtatDemandesModules,
} from "../../services/moduleRequestsService.js";
import {
  allocateMatriculePrefix,
  getCompanyKycDocument,
  getCompanySettings,
  updateCompanyProfile,
  updateCompanySettings,
} from "../../services/companySettingsService.js";
import {
  createLeaveType,
  deleteLeaveType,
  listLeaveTypes,
  updateLeaveType,
} from "../../services/leaveTypesService.js";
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

async function getWritableCompanyId(req, res) {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return null;
  try {
    await assertCanWriteCompanySettings(req.user, companyId);
    return companyId;
  } catch (err) {
    res.status(err.status || 403).json({ message: err.message });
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
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  const company = await one(
    `SELECT c.name, c.company_type AS "companyType",
            COALESCE(NULLIF(TRIM(c.country), ''), NULLIF(TRIM(s.country), ''), '') AS country
     FROM companies c
     LEFT JOIN company_settings s ON s.company_id = c.id
     WHERE c.id = ?`,
    [companyId],
  );
  const companyName = String(req.query.companyName || company?.name || "");
  const matriculePrefix = await allocateMatriculePrefix(
    { one, many },
    {
      name: companyName,
      companyType: company?.companyType,
      country: company?.country,
      excludeCompanyId: companyId,
    },
  );
  return res.json({ matriculePrefix });
});

router.put("/", requireRole(...COMPANY_STAFF_ROLES), async (req, res) => {
  const companyId = await getWritableCompanyId(req, res);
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
  const companyId = await getWritableCompanyId(req, res);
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
 * /api/settings/entreprise/employee-count-request:
 *   post:
 *     tags: [Paramètres entreprise]
 *     summary: Demander à l'équipe GIE de changer l'effectif déclaré
 *     description: L'effectif déclaré n'est plus modifiable directement ; une seule demande en attente.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [employeeCount]
 *             properties:
 *               employeeCount: { type: string, enum: ["1-10", "11-50", "51-200", "200+"] }
 *               message: { type: string }
 *     responses:
 *       200:
 *         description: Effectif déclaré et demande en attente
 *       400:
 *         description: Tranche invalide ou identique à l'actuelle
 *       409:
 *         description: Demande identique déjà en attente
 */
router.post(
  "/employee-count-request",
  requireRole(...COMPANY_ADMIN_ROLES),
  async (req, res) => {
    const companyId = await getWritableCompanyId(req, res);
    if (companyId == null) return undefined;
    try {
      return res.json(
        await requestEmployeeCountChange(
          companyId,
          req.body?.employeeCount,
          req.body?.message,
          await auditFromRequest(req),
        ),
      );
    } catch (err) {
      return res.status(err.status || 500).json({ message: err.message });
    }
  },
);

router.get("/documents/:docKey", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await getCompanyKycDocument(companyId, req.params.docKey));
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
  const companyId = await getWritableCompanyId(req, res);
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

/** Entreprise GIE seule : état des modules et demande en attente. */
router.get("/module-requests", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await lireEtatDemandesModules(companyId));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/** Demande de modules complémentaires (transmise à Quitus si l'offre l'inclut). Réservée aux responsables. */
router.post("/module-requests", requireRole(...COMPANY_ADMIN_ROLES), async (req, res) => {
  const { assertPdg, holdingIdForCompany } = await import("../../services/groupAppointmentService.js");
  if (await holdingIdForCompany(req.user.companyId)) {
    try {
      await assertPdg(req.user, "Seul le PDG peut changer les modules souscrits du groupe");
    } catch (err) {
      return res.status(err.status || 403).json({ message: err.message });
    }
  }
  const companyId = await getWritableCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(
      await creerDemandeModules(companyId, req.body?.modules, await auditFromRequest(req)),
    );
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/settings/entreprise/types-conges:
 *   get:
 *     tags: [Paramètres entreprise]
 *     summary: Types de congés de l'entreprise (actifs et inactifs)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Liste des types (label, annualDays — null si hors quota —, carryOverMax, isActive)
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *   post:
 *     tags: [Paramètres entreprise]
 *     summary: Créer un type de congé (compte de l'entreprise uniquement, pas le siège)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [label]
 *             properties:
 *               label: { type: string }
 *               annualDays: { type: number, nullable: true, description: "null = hors quota" }
 *               carryOverMax: { type: number, description: "Jours reportables sur l'année suivante" }
 *               deductibleFromAnnual: { type: boolean, description: "Hors quota, imputable sur le congé annuel au choix de chaque demande" }
 *               isActive: { type: boolean }
 *     responses:
 *       201:
 *         description: Type créé
 *       409:
 *         description: Libellé déjà utilisé
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
/** Les types de congés ne se modifient que depuis le compte de l'entreprise elle-même (ni siège ni plateforme). */
async function getOwnCompanyId(req, res) {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return null;
  if (Number(req.user?.companyId) !== Number(companyId)) {
    res.status(403).json({
      message: "Les types de congés sont gérés par la direction de l'entreprise concernée.",
    });
    return null;
  }
  return companyId;
}

router.get("/types-conges", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await listLeaveTypes(companyId));
});

router.post("/types-conges", requireRole(...COMPANY_STAFF_ROLES), async (req, res) => {
  const companyId = await getOwnCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.status(201).json(await createLeaveType(companyId, req.body || {}));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/settings/entreprise/types-conges/{id}:
 *   put:
 *     tags: [Paramètres entreprise]
 *     summary: Modifier un type de congé (un renommage s'applique aussi aux demandes existantes)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               label: { type: string }
 *               annualDays: { type: number, nullable: true }
 *               carryOverMax: { type: number }
 *               deductibleFromAnnual: { type: boolean }
 *               isActive: { type: boolean }
 *     responses:
 *       200:
 *         description: Type mis à jour
 *       404:
 *         description: Type introuvable
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *   delete:
 *     tags: [Paramètres entreprise]
 *     summary: Supprimer un type de congé jamais utilisé
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Type supprimé
 *       409:
 *         description: Type utilisé par des demandes (à désactiver)
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.put("/types-conges/:id", requireRole(...COMPANY_STAFF_ROLES), async (req, res) => {
  const companyId = await getOwnCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await updateLeaveType(companyId, req.params.id, req.body || {}));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/types-conges/:id", requireRole(...COMPANY_STAFF_ROLES), async (req, res) => {
  const companyId = await getOwnCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await deleteLeaveType(companyId, req.params.id));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * Adresses à afficher sur la carte : l'entreprise courante et, pour un siège ou une mère,
 * ses entreprises mères et filiales.
 */
router.get("/locations", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const self = await getCompanyById(companyId);
    const entities = [
      { id: companyId, name: self?.name || "", companyType: self?.companyType || "standalone", status: self?.status || "active", motherName: "" },
    ];
    if (Number(req.user.companyId) === Number(companyId) && (await isHoldingAdmin(req.user))) {
      const overview = await getGroupOverview(companyId);
      for (const mere of overview.mothers || []) {
        if (mere.id) entities.push({ ...mere, motherName: "" });
      }
      for (const sub of overview.subsidiaries || []) entities.push(sub);
    }

    const ids = entities.map((e) => Number(e.id));
    const rows = await many(
      `SELECT * FROM company_settings WHERE company_id IN (${ids.map(() => "?").join(", ")})`,
      ids,
    );
    const byId = new Map(rows.map((row) => [Number(row.company_id), row]));

    return res.json(
      entities.map((e) => {
        const s = byId.get(Number(e.id)) || {};
        return {
          id: e.id,
          name: s.company_name || e.name || "",
          companyType: e.companyType || "standalone",
          status: e.status || "active",
          motherName: e.motherName || "",
          country: s.country || e.country || "",
          city: s.city || "",
          address: s.address || "",
          phone: s.company_phone || s.phone || "",
          isCurrent: Number(e.id) === Number(companyId),
        };
      }),
    );
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
