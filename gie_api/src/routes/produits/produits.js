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
  createProduit,
  createProduitsBatch,
  deleteProduit,
  getProduitById,
  listCategories,
  listProduits,
  updateProduit,
} from "../../services/produitsService.js";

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

/**
 * @openapi
 * /api/produits:
 *   get:
 *     tags: [Produits]
 *     summary: Liste des produits
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: q
 *         schema: { type: string }
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [Actif, Inactif] }
 *       - in: query
 *         name: category
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Catalogue produits (offre GIE + Quitus)
 *       403:
 *         description: Module ou offre Quitus manquant
 *   post:
 *     tags: [Produits]
 *     summary: Créer un produit
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Produit créé
 */
router.get("/", readProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(
    await listProduits(companyId, {
      q: req.query.q,
      status: req.query.status,
      category: req.query.category,
    }),
  );
});

router.post("/", ...writeProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const produit = await createProduit(companyId, req.body || {});
    return res.status(201).json(produit);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/produits/categories:
 *   get:
 *     tags: [Produits]
 *     summary: Catégories dérivées du catalogue
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Liste { name, count }
 */
router.get("/categories", readProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await listCategories(companyId));
});

/**
 * @openapi
 * /api/produits/batch:
 *   post:
 *     tags: [Produits]
 *     summary: Importer plusieurs produits
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Produits créés
 */
router.post("/batch", ...writeProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  const items = Array.isArray(req.body)
    ? req.body
    : Array.isArray(req.body?.produits)
      ? req.body.produits
      : Array.isArray(req.body?.products)
        ? req.body.products
        : [];
  try {
    const created = await createProduitsBatch(companyId, items);
    return res.status(201).json(created);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/produits/{id}:
 *   get:
 *     tags: [Produits]
 *     summary: Détail d'un produit
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Produit
 *   patch:
 *     tags: [Produits]
 *     summary: Modifier un produit
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Produit mis à jour
 *   delete:
 *     tags: [Produits]
 *     summary: Soft-delete d'un produit
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Produit supprimé
 */
router.get("/:id", readProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  const produit = await getProduitById(req.params.id, companyId);
  if (!produit) return res.status(404).json({ message: "Produit introuvable" });
  return res.json(produit);
});

router.patch("/:id", ...writeProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await updateProduit(req.params.id, companyId, req.body || {}));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/:id", ...writeProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await deleteProduit(req.params.id, companyId));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
