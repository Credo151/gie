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
  assignLooseStock,
  createCategory,
  createMovement,
  createWarehouse,
  deleteCategory,
  deleteMovement,
  deleteProduit,
  deleteWarehouse,
  getCategoryById,
  getProduitById,
  getWarehouseById,
  listCategories,
  listProduits,
  listMovements,
  listWarehouseStock,
  listWarehouses,
  setWarehouseStock,
  updateCategory,
  updateProduit,
  updateMovement,
  updateWarehouse,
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

router.get("/categories/:id", readProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  const category = await getCategoryById(req.params.id, companyId);
  if (!category) return res.status(404).json({ message: "Catégorie introuvable" });
  return res.json(category);
});

router.post("/categories", ...writeProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.status(201).json(await createCategory(companyId, req.body || {}));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.patch("/categories/:id", ...writeProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await updateCategory(req.params.id, companyId, req.body || {}));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/categories/:id", ...writeProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await deleteCategory(req.params.id, companyId));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.get("/entrepots", readProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await listWarehouses(companyId));
});

router.get("/entrepots/:id", readProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  const warehouse = await getWarehouseById(req.params.id, companyId);
  if (!warehouse) return res.status(404).json({ message: "Entrepôt introuvable" });
  return res.json(warehouse);
});

router.get("/entrepots/:id/stock", readProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await listWarehouseStock(companyId, req.params.id));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.post("/entrepots", ...writeProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.status(201).json(await createWarehouse(companyId, req.body || {}));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.patch("/entrepots/:id", ...writeProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await updateWarehouse(req.params.id, companyId, req.body || {}));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.put("/entrepots/:id/stock", ...writeProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await setWarehouseStock(companyId, req.params.id, req.body || {}));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.post("/entrepots/:id/stock/rattacher", ...writeProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const productId = req.body?.productId ?? req.body?.produitId;
    return res.json(await assignLooseStock(companyId, req.params.id, productId));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.get("/mouvements", readProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return res.json(await listMovements(companyId));
});

router.post("/mouvements", ...writeProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.status(201).json(await createMovement(companyId, req.body || {}));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.patch("/mouvements/:id", ...writeProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await updateMovement(req.params.id, companyId, req.body || {}));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/mouvements/:id", ...writeProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await deleteMovement(req.params.id, companyId));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.delete("/entrepots/:id", ...writeProduits, async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    return res.json(await deleteWarehouse(req.params.id, companyId));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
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
