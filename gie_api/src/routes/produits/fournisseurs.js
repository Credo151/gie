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
  createFournisseur,
  deleteFournisseur,
  getFournisseurById,
  listFournisseurs,
  updateFournisseur,
} from "../../services/fournisseursService.js";
import { synchroniserTiersQuitusGroupe } from "../../services/quitusTiersSync.js";

const router = Router();

router.use(
  authenticate,
  requireCompanyStaff,
  requireEnabledCompanyModule("produits"),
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

const readProduits = requireModuleAccess("produits", { openRead: true });
const writeProduits = [
  requireModuleAccess("produits"),
  requireRole(...COMPANY_MANAGER_ROLES),
];

router.get("/", readProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await listFournisseurs(companyId));
});

router.post("/", ...writeProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const fournisseur = await createFournisseur(companyId, req.body || {});
    const quitusSync = await synchroniserTiersQuitusGroupe(
      companyId,
      fournisseur,
      "enregistrer",
      "fournisseur",
    );
    return res.status(201).json({ ...fournisseur, quitusSync });
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.get("/:id", readProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  const fournisseur = await getFournisseurById(req.params.id, companyId);
  if (!fournisseur) return res.status(404).json({ message: "Fournisseur introuvable" });
  return res.json(fournisseur);
});

router.patch("/:id", ...writeProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const fournisseur = await updateFournisseur(req.params.id, companyId, req.body || {});
    const quitusSync = await synchroniserTiersQuitusGroupe(
      companyId,
      fournisseur,
      "enregistrer",
      "fournisseur",
    );
    return res.json({ ...fournisseur, quitusSync });
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/:id", ...writeProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const supprime = await deleteFournisseur(req.params.id, companyId);
    const quitusSync = await synchroniserTiersQuitusGroupe(
      companyId,
      { id: supprime.id },
      "retirer",
      "fournisseur",
    );
    return res.json({ ...supprime, quitusSync });
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
