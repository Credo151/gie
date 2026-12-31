import { Router } from "express";
import {
  authenticate,
  requireCompanyStaff,
  requireEnabledCompanyModule,
  requireGrantFromMethod,
  requireRole,
} from "../../middleware/auth.js";
import { COMPANY_MANAGER_ROLES } from "../../constants/roles.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import { peutGererArchives } from "../../services/archiveAccess.js";
import { contratEstClos, estDansArchives } from "../../services/documentsService.js";
import {
  createContrat,
  deleteContrat,
  getContratById,
  getContratFichier,
  listContratParties,
  listContrats,
  statutNormalise,
  updateContrat,
} from "../../services/contratsService.js";

const MESSAGE_ARCHIVES =
  "Seuls l'administrateur et l'équipe technique peuvent archiver un contrat";

const router = Router();

router.use(
  authenticate,
  requireCompanyStaff,
  requireEnabledCompanyModule("administrations"),
  requireGrantFromMethod("administrations.gestion-contrats"),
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

const writeAdmin = requireRole(...COMPANY_MANAGER_ROLES);

router.get("/", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await listContrats(companyId));
});

router.get("/parties", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const type = String(req.query.type || "Client");
    return res.json(await listContratParties(companyId, type, req.query.keepPartieId));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.post("/", writeAdmin, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const statut = statutNormalise(req.body?.statut, "Actif");
    if (
      contratEstClos(statut) &&
      req.body?.fichier &&
      !(await peutGererArchives(req.user, companyId))
    ) {
      return res.status(403).json({ message: MESSAGE_ARCHIVES });
    }
    const contrat = await createContrat(companyId, req.body || {});
    return res.status(201).json(contrat);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.get("/:id/fichier", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const fichier = await getContratFichier(req.params.id, companyId);
    if (
      (await estDansArchives(companyId, fichier.dossierId)) &&
      !(await peutGererArchives(req.user, companyId))
    ) {
      return res.status(403).json({
        message: "Accès aux archives réservé à l'administrateur et à l'équipe technique",
      });
    }
    return res.json(fichier);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.get("/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  const contrat = await getContratById(req.params.id, companyId);
  if (!contrat) return res.status(404).json({ message: "Contrat introuvable" });
  return res.json(contrat);
});

router.patch("/:id", writeAdmin, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const existing = await getContratById(req.params.id, companyId);
    if (!existing) return res.status(404).json({ message: "Contrat introuvable" });
    const suivant = statutNormalise(req.body?.statut ?? existing.statut, existing.statut);
    const changeArchivage = contratEstClos(existing.statut) !== contratEstClos(suivant);
    const depotArchive = contratEstClos(suivant) && req.body?.fichier;
    if (
      (changeArchivage || depotArchive) &&
      !(await peutGererArchives(req.user, companyId))
    ) {
      return res.status(403).json({ message: MESSAGE_ARCHIVES });
    }
    return res.json(await updateContrat(req.params.id, companyId, req.body || {}));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/:id", writeAdmin, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const existing = await getContratById(req.params.id, companyId);
    if (!existing) return res.status(404).json({ message: "Contrat introuvable" });
    if (existing.fichierId && !(await peutGererArchives(req.user, companyId))) {
      return res.status(403).json({ message: MESSAGE_ARCHIVES });
    }
    return res.json(await deleteContrat(req.params.id, companyId));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
