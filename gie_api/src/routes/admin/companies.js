import { Router } from "express";
import {
  authenticate,
  requirePlatformStaff,
  requireRole,
  requireSuperAdmin,
} from "../../middleware/auth.js";
import { GIE_FINANCE, PLATFORM_FULL_ACCESS_ROLES } from "../../constants/roles.js";
import {
  deleteFactureRecue,
  getFactureRecueFichier,
  getTvaControl,
  importFacturesRecues,
} from "../../services/tvaControlService.js";
import {
  changerOffreQuitusPlateforme,
  createCompanyByPlatform,
  relancerDemandeQuitusPlateforme,
} from "../../services/groupService.js";
import {
  deleteCompany,
  getCompanyById,
  getCompanyRecord,
  getPlatformStats,
  listCompanies,
  resendCompanyCredentials,
  updateCompanyModules,
  updateCompanyName,
  updateCompanyStatus,
} from "../../services/companiesService.js";
import { getEmployeeUsage, setEmployeeQuota } from "../../services/headcountService.js";
import { auditFromRequest } from "../../utils/requestMeta.js";
import { listQuotaAlerts } from "../../services/quotaAlertService.js";
import {
  getDeclaredHeadcount,
  listEmployeeCountRequests,
  rejectEmployeeCountRequest,
  setDeclaredHeadcount,
} from "../../services/employeeCountService.js";

const router = Router();

router.use(authenticate, requirePlatformStaff);

/**
 * @openapi
 * /api/admin/companies/quota-alerts:
 *   get:
 *     tags: [Entreprises]
 *     summary: Clients proches de leur plafond d'employés, ou qui l'ont atteint ou dépassé
 *     description: Niveaux near, reached, tolerance ou blocked, les plus graves d'abord.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Liste des entreprises concernées avec effectif, quota et surplus
 */
router.get("/quota-alerts", async (_req, res) => {
  try {
    return res.json(await listQuotaAlerts());
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/admin/companies/employee-count-requests:
 *   get:
 *     tags: [Entreprises]
 *     summary: Demandes de changement d'effectif déclaré en attente
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Entreprises concernées, tranche actuelle et demandée, employés facturables
 */
router.get("/employee-count-requests", async (_req, res) => {
  try {
    return res.json(await listEmployeeCountRequests());
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/admin/companies/stats:
 *   get:
 *     tags: [Entreprises]
 *     summary: Statistiques plateforme
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Compteurs entreprises, employés, utilisateurs
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/stats", async (_req, res) => {
  return res.json(await getPlatformStats());
});

/**
 * @openapi
 * /api/admin/companies:
 *   get:
 *     tags: [Entreprises]
 *     summary: Liste des entreprises
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: topLevel
 *         schema: { type: string, enum: ["1"] }
 *         description: "1 = sièges et autonomes uniquement (mères et filiales exclues)"
 *       - in: query
 *         name: parentId
 *         schema: { type: integer }
 *       - in: query
 *         name: companyType
 *         schema: { type: string, enum: [standalone, holding, subsidiary] }
 *     responses:
 *       200:
 *         description: Entreprises avec modules et compteurs
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *   post:
 *     tags: [Entreprises]
 *     summary: Créer une entreprise
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name: { type: string }
 *               slug: { type: string }
 *               groupMode:
 *                 type: boolean
 *                 description: Active le mode siège / groupe multinational
 *               companyType:
 *                 type: string
 *                 enum: [standalone, holding, subsidiary]
 *               parentId:
 *                 type: integer
 *                 description: ID du siège (requis si companyType=subsidiary)
 *               country: { type: string }
 *               withQuitus:
 *                 type: boolean
 *                 description: Offre GIE + Quitus, envoie la demande d'approbation à Quitus (résultat dans quitusDemande)
 *               modules:
 *                 type: array
 *                 items: { type: string }
 *               adminUsername: { type: string }
 *               adminPassword: { type: string }
 *               adminEmail: { type: string }
 *               adminFullName: { type: string }
 *     responses:
 *       201:
 *         description: Entreprise créée
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/", async (req, res) => {
  const filters = {};
  if (req.query.parentId) filters.parentId = req.query.parentId;
  if (req.query.companyType) filters.companyType = req.query.companyType;
  if (req.query.topLevel === "1") filters.topLevel = true;
  return res.json(await listCompanies(filters));
});

/**
 * @openapi
 * /api/admin/companies/{id}:
 *   get:
 *     tags: [Entreprises]
 *     summary: Détail d'une entreprise
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Fiche entreprise
 *       404:
 *         description: Entreprise introuvable
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/:id", async (req, res) => {
  const company = await getCompanyById(req.params.id);
  if (!company) {
    return res.status(404).json({ message: "Entreprise introuvable" });
  }
  return res.json(company);
});

router.post("/", requireSuperAdmin, async (req, res) => {
  try {
    const result = await createCompanyByPlatform(req.body || {}, await auditFromRequest(req));
    return res.status(201).json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/admin/companies/{id}/status:
 *   patch:
 *     tags: [Entreprises]
 *     summary: Activer ou suspendre une entreprise
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [status]
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [active, suspended]
 *     responses:
 *       200:
 *         description: Statut mis à jour
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.patch("/:id/status", async (req, res) => {
  try {
    const updated = await updateCompanyStatus(req.params.id, req.body?.status);
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/admin/companies/{id}/name:
 *   patch:
 *     tags: [Entreprises]
 *     summary: Renommer une entreprise (super-admin uniquement)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name: { type: string }
 *     responses:
 *       200:
 *         description: Nom mis à jour
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.patch("/:id/name", requireSuperAdmin, async (req, res) => {
  try {
    const updated = await updateCompanyName(
      req.params.id,
      req.body?.name,
      await auditFromRequest(req),
    );
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/admin/companies/{id}/resend-credentials:
 *   post:
 *     tags: [Entreprises]
 *     summary: Renvoyer l'e-mail d'accès (mot de passe pas encore défini)
 *     description: |
 *       Génère un nouveau lien « Définir mon mot de passe » (les anciens liens sont invalidés).
 *       Sans userId, cible le compte administrateur de l'entreprise.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               userId: { type: integer }
 *     responses:
 *       200:
 *         description: "{ email, emailSent, emailSimulated, emailError, temporaryPassword? }"
 *       404:
 *         description: Entreprise ou compte introuvable
 *       409:
 *         description: Compte désactivé ou mot de passe déjà défini
 */
router.post(
  "/:id/resend-credentials",
  requireRole(...PLATFORM_FULL_ACCESS_ROLES),
  async (req, res) => {
    try {
      return res.json(
        await resendCompanyCredentials(
          req.params.id,
          req.body || {},
          await auditFromRequest(req),
        ),
      );
    } catch (err) {
      return res.status(err.status || 500).json({ message: err.message });
    }
  },
);

/**
 * @openapi
 * /api/admin/companies/{id}/modules:
 *   put:
 *     tags: [Entreprises]
 *     summary: Modules activés pour une entreprise
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [modules]
 *             properties:
 *               modules:
 *                 type: array
 *                 items: { type: string }
 *     responses:
 *       200:
 *         description: Modules mis à jour
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.put("/:id/modules", async (req, res) => {
  try {
    const updated = await updateCompanyModules(req.params.id, req.body?.modules);
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/admin/companies/{id}/quitus-offer:
 *   put:
 *     tags: [Entreprises]
 *     summary: Activer ou retirer l'offre GIE + Quitus
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [withQuitus]
 *             properties:
 *               withQuitus: { type: boolean }
 *     responses:
 *       200:
 *         description: Offre mise à jour ; à l'activation, la demande part à Quitus (`quitusDemande`)
 */
router.put("/:id/quitus-offer", requireRole(...PLATFORM_FULL_ACCESS_ROLES), async (req, res) => {
  try {
    const updated = await changerOffreQuitusPlateforme(
      req.params.id,
      Boolean(req.body?.withQuitus),
      await auditFromRequest(req),
    );
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/admin/companies/{id}/quitus-request:
 *   post:
 *     tags: [Entreprises]
 *     summary: Envoyer ou renvoyer à Quitus la demande de création de la société
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     responses:
 *       200:
 *         description: Fiche entreprise, avec le résultat de l'envoi dans `quitusDemande`
 *       404:
 *         description: Entreprise introuvable
 *       409:
 *         description: Offre GIE + Quitus non activée
 */
router.post("/:id/quitus-request", requireRole(...PLATFORM_FULL_ACCESS_ROLES), async (req, res) => {
  try {
    return res.json(
      await relancerDemandeQuitusPlateforme(req.params.id, await auditFromRequest(req)),
    );
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/admin/companies/{id}:
 *   delete:
 *     tags: [Entreprises]
 *     summary: Soft-delete d'une entreprise
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Entreprise supprimée
 *       404:
 *         description: Entreprise introuvable
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.delete("/:id", requireSuperAdmin, async (req, res) => {
  try {
    return res.json(await deleteCompany(req.params.id));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/admin/companies/{id}/employee-usage:
 *   get:
 *     tags: [Entreprises]
 *     summary: Quota d'employés du groupe et utilisation (pic du mois, surplus)
 *     description: Pour une mère ou une filiale, renvoie le quota du siège, qui couvre tout le groupe.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     responses:
 *       200:
 *         description: Effectif facturable, pic, quota, tolérance, surplus, statut
 *       404:
 *         description: Entreprise introuvable
 *   put:
 *     tags: [Entreprises]
 *     summary: Définir le quota d'employés (siège ou entreprise autonome)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               quota: { type: integer, nullable: true, description: "null = illimité" }
 *     responses:
 *       200:
 *         description: Utilisation recalculée
 *       400:
 *         description: Quota invalide, ou entité rattachée à un siège
 */
router.get("/:id/employee-usage", async (req, res) => {
  try {
    const company = await getCompanyRecord(req.params.id);
    if (!company || company.deleted_at) {
      return res.status(404).json({ message: "Entreprise introuvable" });
    }
    return res.json(await getEmployeeUsage(company.id));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.put(
  "/:id/employee-usage",
  requireRole(...PLATFORM_FULL_ACCESS_ROLES, GIE_FINANCE),
  async (req, res) => {
    try {
      return res.json(
        await setEmployeeQuota(req.params.id, req.body?.quota, await auditFromRequest(req)),
      );
    } catch (err) {
      return res.status(err.status || 500).json({ message: err.message });
    }
  },
);

/**
 * @openapi
 * /api/admin/companies/{id}/declared-headcount:
 *   get:
 *     tags: [Entreprises]
 *     summary: Effectif déclaré, comparé aux employés facturables, et demande en attente
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     responses:
 *       200:
 *         description: Tranche déclarée, effectif réel, écart, demande en attente
 *   put:
 *     tags: [Entreprises]
 *     summary: Fixer l'effectif déclaré (accepte la demande en attente le cas échéant)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [employeeCount]
 *             properties:
 *               employeeCount: { type: string, enum: ["1-10", "11-50", "51-200", "200+"] }
 *     responses:
 *       200:
 *         description: Effectif déclaré mis à jour
 * /api/admin/companies/{id}/declared-headcount/request:
 *   delete:
 *     tags: [Entreprises]
 *     summary: Refuser la demande de changement d'effectif
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     responses:
 *       200:
 *         description: Demande refusée, effectif inchangé
 *       404:
 *         description: Aucune demande en attente
 */
router.get("/:id/declared-headcount", async (req, res) => {
  try {
    return res.json(await getDeclaredHeadcount(req.params.id));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

const requireHeadcountWriter = requireRole(...PLATFORM_FULL_ACCESS_ROLES, GIE_FINANCE);

router.put("/:id/declared-headcount", requireHeadcountWriter, async (req, res) => {
  try {
    return res.json(
      await setDeclaredHeadcount(
        req.params.id,
        req.body?.employeeCount,
        await auditFromRequest(req),
      ),
    );
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/:id/declared-headcount/request", requireHeadcountWriter, async (req, res) => {
  try {
    return res.json(await rejectEmployeeCountRequest(req.params.id, await auditFromRequest(req)));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

const requireTvaWriter = requireRole(...PLATFORM_FULL_ACCESS_ROLES, GIE_FINANCE);

/**
 * @openapi
 * /api/admin/companies/{id}/tva:
 *   get:
 *     tags: [Entreprises]
 *     summary: Contrôle TVA (collectée sur factures émises, payée sur factures reçues)
 *     description: |
 *       Totaux par devise, sans conversion. Les factures émises en brouillon ou refusées sont exclues.
 *       Pour un siège avec filiales, la vue est consolidée par défaut (consolide=0 pour le siège seul).
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *       - { in: query, name: periode, schema: { type: string, enum: [mois, trimestre, annee] } }
 *       - { in: query, name: annee, schema: { type: integer } }
 *       - { in: query, name: mois, schema: { type: integer, minimum: 1, maximum: 12 } }
 *       - { in: query, name: trimestre, schema: { type: integer, minimum: 1, maximum: 4 } }
 *       - { in: query, name: consolide, schema: { type: string, enum: ["0", "1"] } }
 *     responses:
 *       200:
 *         description: Période, factures émises / reçues, totaux et solde par devise
 *       404:
 *         description: Entreprise introuvable
 */
router.get("/:id/tva", async (req, res) => {
  try {
    return res.json(await getTvaControl(req.params.id, req.query));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/admin/companies/{id}/factures-recues/import:
 *   post:
 *     tags: [Entreprises]
 *     summary: Importer des factures reçues (TVA payée)
 *     description: Tout ou rien — une ligne invalide bloque l'import. Doublons (émetteur + numéro) ignorés.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [rows]
 *             properties:
 *               entityId: { type: integer, description: "Siège (défaut) ou filiale destinataire" }
 *               rows:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     line: { type: integer }
 *                     date: { type: string, example: "15/03/2026" }
 *                     emetteur: { type: string }
 *                     numero: { type: string }
 *                     montant: { type: string, example: "118000" }
 *                     tva: { type: string, example: "18000" }
 *                     devise: { type: string, example: "XOF" }
 *                     fichier:
 *                       type: object
 *                       description: Justificatif (facture PDF) — 5 par import, 5 Mo chacun
 *                       properties:
 *                         name: { type: string }
 *                         type: { type: string, example: "application/pdf" }
 *                         dataUrl: { type: string }
 *     responses:
 *       200:
 *         description: Nombre de factures importées et doublons ignorés
 *       400:
 *         description: Lignes invalides (détail dans errors)
 */
router.post("/:id/factures-recues/import", requireTvaWriter, async (req, res) => {
  try {
    const result = await importFacturesRecues(
      req.params.id,
      req.body?.rows,
      req.body?.entityId ?? null,
      await auditFromRequest(req),
    );
    return res.json(result);
  } catch (err) {
    return res
      .status(err.status || 500)
      .json({ message: err.message, ...(err.errors ? { errors: err.errors } : {}) });
  }
});

/**
 * @openapi
 * /api/admin/companies/{id}/factures-recues/{factureId}/fichier:
 *   get:
 *     tags: [Entreprises]
 *     summary: Justificatif d'une facture reçue (data URL)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: "{ name, type, url }"
 *       404:
 *         description: Facture introuvable ou sans justificatif
 */
router.get("/:id/factures-recues/:factureId/fichier", async (req, res) => {
  try {
    return res.json(await getFactureRecueFichier(req.params.id, req.params.factureId));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/:id/factures-recues/:factureId", requireTvaWriter, async (req, res) => {
  try {
    return res.json(
      await deleteFactureRecue(req.params.id, req.params.factureId, await auditFromRequest(req)),
    );
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
