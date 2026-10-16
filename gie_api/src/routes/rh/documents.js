import { Router } from "express";
import { authenticate, requireCompanyStaff, requireModuleAccess } from "../../middleware/auth.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import {
  createDossier,
  createFichiers,
  deleteDossier,
  deleteFichier,
  getDossierById,
  listDossiers,
  listFichiers,
  moveDossierContent,
  renameDossier,
  renameFichier,
} from "../../services/documentsService.js";

const router = Router();

router.use(authenticate, requireCompanyStaff, requireModuleAccess("rh"));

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

async function handle(res, fn) {
  try {
    return res.json(await fn());
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
}

/**
 * @openapi
 * /api/rh/documents/dossiers:
 *   get:
 *     tags: [Documents RH]
 *     summary: Liste des dossiers
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Dossiers avec nombre de fichiers
 */
router.get("/dossiers", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return handle(res, () => listDossiers(companyId));
});

/**
 * @openapi
 * /api/rh/documents/dossiers/new:
 *   post:
 *     tags: [Documents RH]
 *     summary: Créer un dossier
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [nom]
 *             properties:
 *               nom: { type: string, example: Contrats internes }
 *     responses:
 *       201:
 *         description: Dossier créé
 */
router.post("/dossiers/new", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const created = await createDossier(companyId, req.body?.nom);
    return res.status(201).json(created);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/rh/documents/dossiers/{id}:
 *   get:
 *     tags: [Documents RH]
 *     summary: Détail d'un dossier
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Dossier
 *   patch:
 *     tags: [Documents RH]
 *     summary: Renommer un dossier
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
 *             required: [nom]
 *             properties:
 *               nom: { type: string }
 *     responses:
 *       200:
 *         description: Dossier renommé
 *   delete:
 *     tags: [Documents RH]
 *     summary: Supprimer un dossier et ses fichiers
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Supprimé
 */
router.get("/dossiers/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return handle(res, () => getDossierById(companyId, req.params.id));
});

router.patch("/dossiers/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return handle(res, () => renameDossier(companyId, req.params.id, req.body?.nom));
});

router.delete("/dossiers/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return handle(res, () => deleteDossier(companyId, req.params.id));
});

/**
 * @openapi
 * /api/rh/documents/dossiers/{id}/move:
 *   post:
 *     tags: [Documents RH]
 *     summary: Déplacer le contenu vers un autre dossier puis supprimer la source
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
 *             required: [targetId]
 *             properties:
 *               targetId: { type: integer }
 *     responses:
 *       200:
 *         description: Dossier cible mis à jour
 */
router.post("/dossiers/:id/move", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return handle(res, () =>
    moveDossierContent(companyId, req.params.id, req.body?.targetId),
  );
});

/**
 * @openapi
 * /api/rh/documents/dossiers/{id}/fichiers:
 *   get:
 *     tags: [Documents RH]
 *     summary: Fichiers d'un dossier
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Liste des fichiers
 */
router.get("/dossiers/:id/fichiers", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return handle(res, () => listFichiers(companyId, req.params.id));
});

/**
 * @openapi
 * /api/rh/documents/dossiers/{id}/fichiers/new:
 *   post:
 *     tags: [Documents RH]
 *     summary: Ajouter des fichiers à un dossier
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
 *             properties:
 *               fichiers:
 *                 type: array
 *                 items:
 *                   type: object
 *                   required: [nom, url]
 *                   properties:
 *                     nom: { type: string }
 *                     url: { type: string }
 *                     mimeType: { type: string }
 *     responses:
 *       201:
 *         description: Fichiers créés
 */
router.post("/dossiers/:id/fichiers/new", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  try {
    const items = req.body?.fichiers ?? req.body;
    const created = await createFichiers(companyId, req.params.id, items);
    return res.status(201).json(created);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * @openapi
 * /api/rh/documents/dossiers/{id}/fichiers/{fichierId}:
 *   patch:
 *     tags: [Documents RH]
 *     summary: Renommer un fichier
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *         description: Identifiant du dossier
 *       - in: path
 *         name: fichierId
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [nom]
 *             properties:
 *               nom: { type: string }
 *     responses:
 *       200:
 *         description: Fichier renommé
 *   delete:
 *     tags: [Documents RH]
 *     summary: Supprimer un fichier
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *         description: Identifiant du dossier
 *       - in: path
 *         name: fichierId
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Supprimé
 */
router.patch("/dossiers/:id/fichiers/:fichierId", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return handle(res, () =>
    renameFichier(companyId, req.params.id, req.params.fichierId, req.body?.nom),
  );
});

router.delete("/dossiers/:id/fichiers/:fichierId", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return handle(res, () =>
    deleteFichier(companyId, req.params.id, req.params.fichierId),
  );
});

export default router;
