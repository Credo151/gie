import { Router } from "express";
import {
  authenticate,
  requireCompanyStaff,
  requireEnabledCompanyModule,
  requireModuleAccess,
  requireRole,
} from "../../middleware/auth.js";
import { COMPANY_MANAGER_ROLES } from "../../constants/roles.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import {
  createEncaissement,
  createFacture,
  decideEncaissement,
  deleteFacture,
  getFactureById,
  listEncaissements,
  listFactureRelances,
  listFactures,
  relancerFacture,
  relancerFacturesEnRetard,
  updateFacture,
} from "../../services/facturesService.js";
import { sendInvoicePaymentEmail } from "../../services/mailService.js";

const router = Router();

router.use(
  authenticate,
  requireCompanyStaff,
  requireEnabledCompanyModule("factures"),
  requireModuleAccess("factures"),
);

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
 * /api/factures:
 *   get:
 *     tags: [Factures]
 *     summary: Liste des factures
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Liste des factures de l'entreprise
 *   post:
 *     tags: [Factures]
 *     summary: Créer une facture
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Facture créée
 */
router.get("/", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await listFactures(companyId, req.query || {}));
});

router.post("/", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  try {
    const created = await createFacture(companyId, req.body || {});
    return res.status(201).json(created);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.post(
  "/relancer-retards",
  requireRole(...COMPANY_MANAGER_ROLES),
  async (req, res) => {
    const companyId = await getCompanyId(req, res);
    if (companyId == null) return undefined;
    try {
      const result = await relancerFacturesEnRetard(companyId, {
        actorId: req.user?.id ?? null,
        message: req.body?.message || "",
      });
      return res.json(result);
    } catch (err) {
      return res.status(err.status || 500).json({ message: err.message });
    }
  },
);

router.get("/:id/relances", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await listFactureRelances(companyId, req.params.id));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.post("/:id/relances", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const result = await relancerFacture(companyId, req.params.id, {
      ...(req.body || {}),
      actorId: req.user?.id ?? null,
    });
    return res.status(201).json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.post("/:id/encaissements", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const result = await createEncaissement(companyId, req.params.id, req.body || {});
    return res.status(201).json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.get("/:id/encaissements", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await listEncaissements(companyId, req.params.id));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.post(
  "/:id/encaissements/:encaissementId/:decision",
  requireRole(...COMPANY_MANAGER_ROLES),
  async (req, res) => {
    const companyId = await getCompanyId(req, res);
    if (companyId == null) return undefined;
    try {
      return res.json(
        await decideEncaissement(
          companyId,
          req.params.id,
          req.params.encaissementId,
          req.params.decision,
        ),
      );
    } catch (err) {
      return res.status(err.status || 500).json({ message: err.message });
    }
  },
);

router.post("/:id/lien-paiement", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  const facture = await getFactureById(req.params.id, companyId);
  if (!facture) {
    return res.status(404).json({ message: "Facture introuvable" });
  }

  const paiement = facture.paiement || {};
  return sendInvoicePaymentEmail({
    to: req.body?.to || "",
    clientName: req.body?.clientName || facture.client,
    factureNumero: facture.facture,
    total: facture.total,
    lienPaiement: paiement.lienPaiement,
    passerelleNom: paiement.passerelleNom,
    passerelleType: paiement.passerelleType,
    compteBanque: paiement.afficherCompte ? paiement.compteBanque : "",
    compteNumero: paiement.afficherCompte ? paiement.compteNumero : "",
    modeNom: paiement.modeNom,
    modeCategorie: paiement.modeCategorie,
    modeOperateur: paiement.modeOperateur,
    modeNumero: paiement.modeNumero,
    modeOrdre: paiement.modeOrdre,
    modeAdresseCheque: paiement.modeAdresseCheque,
  })
    .then((result) => res.json({ ...result, lienPaiement: paiement.lienPaiement || "" }))
    .catch((err) => res.status(500).json({ message: err.message }));
});

/**
 * @openapi
 * /api/factures/{id}:
 *   get:
 *     tags: [Factures]
 *     summary: Détail d'une facture
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Fiche facture avec lignes
 *       404:
 *         description: Facture introuvable
 *   patch:
 *     tags: [Factures]
 *     summary: Modifier une facture
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Facture mise à jour
 *   delete:
 *     tags: [Factures]
 *     summary: Supprimer une facture
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Facture supprimée
 */
router.get("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  const facture = await getFactureById(req.params.id, companyId);
  if (!facture) {
    return res.status(404).json({ message: "Facture introuvable" });
  }
  return res.json(facture);
});

router.patch("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  try {
    const updated = await updateFacture(req.params.id, companyId, req.body || {});
    return res.json(updated);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/:id", requireRole(...COMPANY_MANAGER_ROLES), async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;

  try {
    const result = await deleteFacture(req.params.id, companyId);
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
