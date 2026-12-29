import { Router } from "express";
import {
  authenticate,
  companyActionsFor,
  requireCompanyAction,
  requireCompanyStaff,
  requireModuleAccess,
  requireRole,
} from "../../middleware/auth.js";
import { COMPANY_ADMIN_ROLES, COMPANY_MANAGER_ROLES, RH_MANAGER } from "../../constants/roles.js";
import { auditFromRequest } from "../../utils/requestMeta.js";
import { requestQuotaUpgrade } from "../../services/quotaAlertService.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import {
  createEmploye,
  deleteEmploye,
  getEmployeById,
  listEmployes,
  updateEmploye,
} from "../../services/employesService.js";
import { recalculateBulletins } from "../../services/paieService.js";
import { getEmployeeUsage } from "../../services/headcountService.js";
import {
  createEmployeeAssignment,
  deleteEmployeeAssignment,
  listEmployeeAssignments,
  updateEmployeeAssignment,
} from "../../services/employeeAssignmentService.js";
import {
  assertCanGrantEmployeeAccess,
  listEmployeeActivity,
  readEmployeePermissions,
  saveEmployeePermissions,
} from "../../services/employeeAccessService.js";

const router = Router();

router.use(authenticate, requireCompanyStaff, requireModuleAccess("rh"));

/** Sans le droit « voir les salaires », la partie financière de la fiche n'est ni lue ni modifiée. */
function sansFinancier(employe) {
  if (!employe?.formData?.financier) return employe;
  const { financier: _financier, ...formData } = employe.formData;
  return { ...employe, formData };
}

async function voitSalaires(req) {
  return (await companyActionsFor(req.user)).salaires_voir;
}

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
 * /api/rh/employes:
 *   get:
 *     tags: [Employés]
 *     summary: Liste des employés de l'entreprise
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Liste triée par date de création
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { $ref: '#/components/schemas/Employe' }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *   post:
 *     tags: [Employés]
 *     summary: Créer un employé
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/EmployeInput' }
 *     responses:
 *       201:
 *         description: Employé créé
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  const employes = await listEmployes(companyId);
  return res.json((await voitSalaires(req)) ? employes : employes.map(sansFinancier));
});

router.post("/", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  const body = req.body || {};
  if (!body.fullName || !String(body.fullName).trim()) {
    return res.status(400).json({ message: "Le nom complet est requis" });
  }

  try {
    const salaires = await voitSalaires(req);
    const result = await createEmploye(companyId, salaires ? body : sansFinancier(body));
    return res
      .status(201)
      .json(salaires ? result : { ...result, employe: sansFinancier(result.employe) });
  } catch (err) {
    return res
      .status(err.status || 500)
      .json({ message: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

/**
 * @openapi
 * /api/rh/employes/quota:
 *   get:
 *     tags: [Employés]
 *     summary: Utilisation du quota d'employés (groupe entier pour une mère ou une filiale)
 *     description: |
 *       Employés facturables = fiches non supprimées au statut Actif ou En congé.
 *       Le pic du mois sert de base de facturation ; status vaut unlimited, ok, tolerance ou exceeded.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Effectif facturable, pic du mois, quota, tolérance, surplus
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/quota", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await getEmployeeUsage(companyId));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/rh/employes/quota/upgrade-request:
 *   post:
 *     tags: [Employés]
 *     summary: Demander à l'équipe GIE d'augmenter le plafond d'employés ou de changer d'offre
 *     description: Une demande par jour et par entreprise ; l'équipe GIE est prévenue par e-mail.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               message: { type: string, maxLength: 500 }
 *     responses:
 *       200:
 *         description: "{ requested, alreadyRequested }"
 *       400:
 *         description: Offre sans plafond d'employés
 */
router.post(
  "/quota/upgrade-request",
  requireRole(...COMPANY_ADMIN_ROLES, RH_MANAGER),
  async (req, res) => {
    const companyId = await getCompanyId(req, res);
    if (companyId == null) return undefined;
    try {
      const audit = await auditFromRequest(req);
      return res.json(
        await requestQuotaUpgrade(companyId, { name: audit.actorName }, req.body?.message, audit),
      );
    } catch (err) {
      return res.status(err.status || 500).json({ message: err.message });
    }
  },
);

/**
 * @openapi
 * /api/rh/employes/{id}:
 *   get:
 *     tags: [Employés]
 *     summary: Détail d'un employé
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Fiche employé
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Employe' }
 *       404:
 *         description: Employé introuvable
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get("/:id/assignments", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await listEmployeeAssignments(companyId, req.params.id));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.post("/:id/assignments", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const created = await createEmployeeAssignment(
      companyId,
      req.params.id,
      req.body || {},
      await auditFromRequest(req),
    );
    return res.status(201).json(created);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.patch("/:id/assignments/:assignmentId", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(
      await updateEmployeeAssignment(
        companyId,
        req.params.id,
        req.params.assignmentId,
        req.body || {},
      ),
    );
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.get("/:id/permissions", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    await assertCanGrantEmployeeAccess(req.user);
    return res.json(await readEmployeePermissions(companyId, req.params.id));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.put("/:id/permissions", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    await assertCanGrantEmployeeAccess(req.user);
    return res.json(
      await saveEmployeePermissions(
        companyId,
        req.params.id,
        req.body || {},
        await auditFromRequest(req),
      ),
    );
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.get("/:id/activity", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await listEmployeeActivity(companyId, req.params.id, req.query.limit));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/:id/assignments/:assignmentId", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    await deleteEmployeeAssignment(
      companyId,
      req.params.id,
      req.params.assignmentId,
      await auditFromRequest(req),
    );
    return res.status(204).end();
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.get("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  const employe = await getEmployeById(req.params.id, companyId);
  if (!employe) {
    return res.status(404).json({ message: "Employé introuvable" });
  }

  return res.json((await voitSalaires(req)) ? employe : sansFinancier(employe));
});

/**
 * @openapi
 * /api/rh/employes/{id}:
 *   patch:
 *     tags: [Employés]
 *     summary: Modifier un employé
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
 *           schema: { $ref: '#/components/schemas/EmployeInput' }
 *     responses:
 *       200:
 *         description: Employé mis à jour
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Employe' }
 *       404:
 *         description: Employé introuvable
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *   delete:
 *     tags: [Employés]
 *     summary: Supprimer un employé (soft delete)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Employé supprimé
 *       404:
 *         description: Employé introuvable
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.patch("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  try {
    const salaires = await voitSalaires(req);
    const body = req.body || {};
    const updated = await updateEmploye(
      req.params.id,
      companyId,
      salaires ? body : sansFinancier(body),
    );
    if (updated?.id != null) {
      await recalculateBulletins(companyId, { employeId: updated.id });
    }
    return res.json(salaires ? updated : sansFinancier(updated));
  } catch (err) {
    return res
      .status(err.status || 500)
      .json({ message: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.delete(
  "/:id",
  requireRole(...COMPANY_MANAGER_ROLES),
  requireCompanyAction("employes_supprimer"),
  async (req, res) => {
    const companyId = await getCompanyId(req, res);
    if (companyId == null) return undefined;

    try {
      const result = await deleteEmploye(req.params.id, companyId);
      return res.json(result);
    } catch (err) {
      return res.status(err.status || 500).json({ message: err.message });
    }
  },
);

export default router;
