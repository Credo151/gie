import { Router } from "express";
import {
  authenticate,
  requireCompanyStaff,
  requireEnabledCompanyModule,
  requireGrantFromMethod,
  requireModuleAccess,
} from "../../middleware/auth.js";
import { requireResolvedCompanyId } from "../../utils/companyScope.js";
import { assertCompanyActive } from "../../services/companiesService.js";
import { peutGererArchives } from "../../services/archiveAccess.js";
import {
  createDossier,
  createFichiers,
  deleteDossier,
  deleteFichier,
  estDansArchives,
  getDossierById,
  listDossiers,
  listFichiers,
  archiverDossier,
  archiverFichiers,
  moveDossierContent,
  moveFichiers,
  renameDossier,
  renameFichier,
} from "../../services/documentsService.js";

export function createDocumentsRouter({ espace, moduleKey, grantKey = null }) {
const router = Router();

const guards = [
  authenticate,
  requireCompanyStaff,
  requireEnabledCompanyModule(moduleKey),
];
if (grantKey) guards.push(requireGrantFromMethod(grantKey));
else guards.push(requireModuleAccess(moduleKey));
router.use(...guards);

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

async function exigerDroitArchives(req, companyId) {
  if (await peutGererArchives(req.user, companyId)) return;
  const err = new Error("Seuls l'administrateur et l'équipe technique peuvent archiver");
  err.status = 403;
  throw err;
}

async function refuserArchives(req, companyId, ...dossierIds) {
  const ids = dossierIds.filter((id) => id != null && id !== "");
  let dansArchives = false;
  for (const id of ids) {
    if (await estDansArchives(companyId, id)) {
      dansArchives = true;
      break;
    }
  }
  if (!dansArchives) return;
  if (await peutGererArchives(req.user, companyId)) return;
  const err = new Error("Accès aux archives réservé à l'administrateur et à l'équipe technique");
  err.status = 403;
  throw err;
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
  return handle(res, async () =>
    listDossiers(companyId, {
      parentId: req.query.parentId,
      tous: req.query.tous,
      voirArchives: await peutGererArchives(req.user, companyId),
      espace,
    }),
  );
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
    await refuserArchives(req, companyId, req.body?.parentId);
    const created = await createDossier(companyId, req.body?.nom, req.body?.parentId, espace);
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
  return handle(res, async () => {
    await refuserArchives(req, companyId, req.params.id);
    return getDossierById(companyId, req.params.id, espace);
  });
});

router.patch("/dossiers/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return handle(res, async () => {
    await refuserArchives(req, companyId, req.params.id);
    return renameDossier(companyId, req.params.id, req.body?.nom, espace);
  });
});

router.delete("/dossiers/:id", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return handle(res, async () => {
    await refuserArchives(req, companyId, req.params.id);
    return deleteDossier(companyId, req.params.id, espace);
  });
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
router.post("/dossiers/:id/archiver", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return handle(res, async () => {
    await exigerDroitArchives(req, companyId);
    return archiverDossier(companyId, req.params.id, espace);
  });
});

router.post("/dossiers/:id/move", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return handle(res, async () => {
    await refuserArchives(req, companyId, req.params.id, req.body?.targetId);
    return moveDossierContent(companyId, req.params.id, req.body?.targetId, espace);
  });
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
  return handle(res, async () => {
    await refuserArchives(req, companyId, req.params.id);
    return listFichiers(companyId, req.params.id, espace);
  });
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
    await refuserArchives(req, companyId, req.params.id);
    const items = req.body?.fichiers ?? req.body;
    const created = await createFichiers(companyId, req.params.id, items, espace);
    return res.status(201).json(created);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.post("/dossiers/:id/fichiers/archiver", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return handle(res, async () => {
    await exigerDroitArchives(req, companyId);
    await refuserArchives(req, companyId, req.params.id);
    return archiverFichiers(companyId, req.body?.ids, espace);
  });
});

router.post("/dossiers/:id/fichiers/deplacer", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return handle(res, async () => {
    await refuserArchives(req, companyId, req.params.id, req.body?.dossierId);
    return moveFichiers(companyId, req.params.id, req.body?.ids, req.body?.dossierId, espace);
  });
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
  return handle(res, async () => {
    await refuserArchives(req, companyId, req.params.id);
    return renameFichier(companyId, req.params.id, req.params.fichierId, req.body?.nom, espace);
  });
});

router.delete("/dossiers/:id/fichiers/:fichierId", async (req, res) => {
  const companyId = await getCompanyId(req, res);
  if (companyId == null) return undefined;
  return handle(res, async () => {
    await refuserArchives(req, companyId, req.params.id);
    return deleteFichier(companyId, req.params.id, req.params.fichierId, espace);
  });
});

  return router;
}

export default createDocumentsRouter({ espace: "rh", moduleKey: "rh" });
