import { many, one, run, tx } from "../db/client.js";
import {
  MAX_FILES_PER_UPLOAD,
  safeStoredUrl,
  sanitizeFileName,
  validateDocumentSource,
} from "../utils/fileUpload.js";

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export const CONTRATS_DOSSIER = "Contrats";
export const ARCHIVES_DOSSIER = "Archives";
export const ESPACE_RH = "rh";
export const ESPACE_ADMIN = "administrations";

export function normaliserEspace(value) {
  return value === ESPACE_ADMIN ? ESPACE_ADMIN : ESPACE_RH;
}
const STATUTS_ARCHIVES = new Set(["Expiré", "Résilié"]);
const PROFONDEUR_MAX = 8;

function estNomArchives(nom) {
  return String(nom || "").trim().toLowerCase() === ARCHIVES_DOSSIER.toLowerCase();
}

const SELECT_DOSSIER = `
  SELECT d.*,
    (SELECT COUNT(*) FROM document_fichiers f
      WHERE f.dossier_id = d.id AND f.company_id = d.company_id) AS fichiers_count,
    (SELECT COUNT(*) FROM document_dossiers c
      WHERE c.parent_id = d.id AND c.company_id = d.company_id) AS sous_dossiers_count
  FROM document_dossiers d
`;

export function nomDossierDepartement(value) {
  const nom = String(value || "").replace(/\s+/g, " ").trim();
  if (!nom || nom === "—" || nom === "-" || nom === "–") return "";
  return nom.slice(0, 120);
}

export function mapDossierRow(row, chemin = null) {
  if (!row) return null;
  return {
    id: row.id,
    nom: row.nom,
    parentId: row.parent_id || null,
    espace: normaliserEspace(row.espace),
    fichiers: Number(row.fichiers_count ?? row.fichiers ?? 0),
    sousDossiers: Number(row.sous_dossiers_count ?? row.sousDossiers ?? 0),
    ...(chemin ? { chemin } : {}),
  };
}

export function mapFichierRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    dossierId: row.dossier_id,
    nom: row.nom,
    mimeType: row.mime_type || "application/pdf",
    url: safeStoredUrl(row.url),
  };
}

function getDossierRow(companyId, id) {
  return one(
    `${SELECT_DOSSIER} WHERE d.id = ? AND d.company_id = ?`,
    [Number(id), companyId],
  );
}

function lireParentId(value) {
  if (value == null || value === "") return null;
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw httpError(400, "Dossier parent invalide");
  return id;
}

async function siblingId(companyId, nom, parentId, espace = ESPACE_RH) {
  const params = [companyId, normaliserEspace(espace), String(nom || "").trim()];
  let parentSql = "parent_id IS NULL";
  if (parentId != null) {
    parentSql = "parent_id = ?";
    params.push(Number(parentId));
  }
  return one(
    `SELECT id FROM document_dossiers
     WHERE company_id = ? AND espace = ? AND lower(nom) = lower(?) AND ${parentSql}
     ORDER BY id ASC
     LIMIT 1`,
    params,
  );
}

async function cheminDossier(companyId, id) {
  const chemin = [];
  let current = Number(id);
  const vus = new Set();
  while (current && !vus.has(current) && chemin.length < PROFONDEUR_MAX + 2) {
    vus.add(current);
    const row = await one(
      `SELECT id, nom, parent_id FROM document_dossiers
       WHERE id = ? AND company_id = ?`,
      [current, companyId],
    );
    if (!row) break;
    chemin.unshift({ id: row.id, nom: row.nom });
    current = row.parent_id ? Number(row.parent_id) : null;
  }
  return chemin;
}

async function estDescendant(companyId, dossierId, ancetreId) {
  const chemin = await cheminDossier(companyId, dossierId);
  return chemin.some((item) => Number(item.id) === Number(ancetreId));
}

function cheminsEnMemoire(rows) {
  const parId = new Map(rows.map((row) => [Number(row.id), row]));
  return rows.map((row) => {
    const chemin = [];
    let current = row;
    const vus = new Set();
    while (current && !vus.has(Number(current.id)) && chemin.length < PROFONDEUR_MAX + 2) {
      vus.add(Number(current.id));
      chemin.unshift({ id: current.id, nom: current.nom });
      current = current.parent_id ? parId.get(Number(current.parent_id)) : null;
    }
    return mapDossierRow(row, chemin);
  });
}

export async function ensureDossierNom(companyId, nom, parentId = null, espace = ESPACE_RH) {
  const trimmed = String(nom || "").trim();
  if (!trimmed) throw httpError(400, "Nom du dossier requis");
  const parent = parentId == null ? null : Number(parentId);
  const zone = normaliserEspace(espace);
  const existing = await siblingId(companyId, trimmed, parent, zone);
  if (existing) return getDossierById(companyId, existing.id, zone);
  return createDossier(companyId, trimmed, parent, zone);
}

export async function archiveDansDossier(companyId, dossierNom, input, parentId = null, espace = ESPACE_RH) {
  const dossier = await ensureDossierNom(companyId, dossierNom, parentId, espace);
  const [fichier] = await createFichiers(companyId, dossier.id, [input], espace);
  return { dossierId: dossier.id, fichier };
}

export async function listDossiers(companyId, options = {}) {
  const espace = normaliserEspace(options.espace);
  if (espace === ESPACE_ADMIN) {
    await ensureDossierNom(companyId, CONTRATS_DOSSIER, null, ESPACE_ADMIN);
    await classerContratsRacine(companyId);
  }
  const tous = options.tous === true || options.tous === "1" || options.tous === 1;
  const voirArchives = options.voirArchives === true || options.voirArchives === "1";
  if (voirArchives) await ensureDossierNom(companyId, ARCHIVES_DOSSIER, null, espace);
  const parentId = tous ? null : lireParentId(options.parentId);
  if (!tous && parentId != null) {
    await getDossierById(companyId, parentId, espace);
    if (!voirArchives && (await estDansArchives(companyId, parentId))) {
      throw httpError(403, "Accès aux archives réservé à l'administrateur et à l'équipe technique");
    }
  }

  const rows = await many(
    tous
      ? `${SELECT_DOSSIER} WHERE d.company_id = ? AND d.espace = ? ORDER BY d.nom COLLATE NOCASE ASC, d.id ASC`
      : parentId == null
        ? `${SELECT_DOSSIER}
           WHERE d.company_id = ? AND d.espace = ? AND d.parent_id IS NULL
           ORDER BY d.nom COLLATE NOCASE ASC, d.id ASC`
        : `${SELECT_DOSSIER}
           WHERE d.company_id = ? AND d.espace = ? AND d.parent_id = ?
           ORDER BY d.nom COLLATE NOCASE ASC, d.id ASC`,
    tous || parentId == null ? [companyId, espace] : [companyId, espace, parentId],
  );
  if (tous) {
    const avecChemin = cheminsEnMemoire(rows);
    if (voirArchives) return avecChemin;
    return avecChemin.filter((dossier) => !estNomArchives(dossier.chemin?.[0]?.nom));
  }
  if (!voirArchives && parentId == null) {
    return rows.filter((row) => !estNomArchives(row.nom)).map((row) => mapDossierRow(row));
  }
  return rows.map((row) => mapDossierRow(row));
}

export async function estDansArchives(companyId, dossierId) {
  const chemin = await cheminDossier(companyId, dossierId);
  return estNomArchives(chemin[0]?.nom);
}

export function contratEstClos(statut) {
  return STATUTS_ARCHIVES.has(statut);
}

export async function getDossierById(companyId, id, espace = null) {
  const row = await getDossierRow(companyId, id);
  if (!row) throw httpError(404, "Dossier introuvable");
  if (espace && normaliserEspace(row.espace) !== normaliserEspace(espace)) {
    throw httpError(404, "Dossier introuvable");
  }
  return mapDossierRow(row, await cheminDossier(companyId, row.id));
}

export async function createDossier(companyId, nom, parentId = null, espace = ESPACE_RH) {
  const trimmed = String(nom || "").trim();
  if (!trimmed) throw httpError(400, "Nom du dossier requis");
  const zone = normaliserEspace(espace);
  const parent = lireParentId(parentId);
  if (parent != null) {
    const parentDossier = await getDossierById(companyId, parent, zone);
    const chemin = parentDossier.chemin || [];
    if (!chemin.length) throw httpError(404, "Dossier parent introuvable");
    if (chemin.length >= PROFONDEUR_MAX) {
      throw httpError(400, "Ce dossier est déjà trop imbriqué");
    }
  }
  const doublon = await siblingId(companyId, trimmed, parent, zone);
  if (doublon) throw httpError(409, "Un dossier porte déjà ce nom ici");

  try {
    const { id } = await run(
      `INSERT INTO document_dossiers (company_id, nom, parent_id, espace) VALUES (?, ?, ?, ?)`,
      [companyId, trimmed, parent, zone],
    );
    return getDossierById(companyId, id, zone);
  } catch (err) {
    if (String(err?.message || "").includes("UNIQUE")) {
      throw httpError(409, "Un dossier porte déjà ce nom ici");
    }
    throw err;
  }
}

export async function renameDossier(companyId, id, nom, espace = null) {
  const trimmed = String(nom || "").trim();
  if (!trimmed) throw httpError(400, "Nom du dossier requis");
  const actuel = await getDossierById(companyId, id, espace);
  if (!actuel.parentId && estNomArchives(actuel.nom)) {
    throw httpError(403, "Le dossier Archives ne peut pas être renommé");
  }
  const doublon = await siblingId(companyId, trimmed, actuel.parentId, actuel.espace);
  if (doublon && Number(doublon.id) !== Number(id)) {
    throw httpError(409, "Un dossier porte déjà ce nom ici");
  }

  try {
    await run(
      `UPDATE document_dossiers
       SET nom = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND company_id = ?`,
      [trimmed, Number(id), companyId],
    );
  } catch (err) {
    if (String(err?.message || "").includes("UNIQUE")) {
      throw httpError(409, "Un dossier porte déjà ce nom ici");
    }
    throw err;
  }
  return getDossierById(companyId, id, actuel.espace);
}

export async function deleteDossier(companyId, id, espace = null) {
  const dossier = await getDossierById(companyId, id, espace);
  if (!dossier.parentId && estNomArchives(dossier.nom)) {
    throw httpError(403, "Le dossier Archives ne peut pas être supprimé");
  }
  const enfants = await many(
    `SELECT id FROM document_dossiers WHERE company_id = ? AND parent_id = ?`,
    [companyId, Number(id)],
  );
  for (const enfant of enfants) {
    await deleteDossier(companyId, enfant.id, dossier.espace);
  }
  await run(
    `DELETE FROM document_fichiers WHERE dossier_id = ? AND company_id = ?`,
    [Number(id), companyId],
  );
  await run(
    `DELETE FROM document_dossiers WHERE id = ? AND company_id = ?`,
    [Number(id), companyId],
  );
  return { ok: true };
}

export async function moveDossierContent(companyId, sourceId, targetId, espace = null) {
  if (Number(sourceId) === Number(targetId)) {
    throw httpError(400, "Dossier source et cible identiques");
  }
  const source = await getDossierById(companyId, sourceId, espace);
  if (!source.parentId && estNomArchives(source.nom)) {
    throw httpError(403, "Le dossier Archives ne peut pas être déplacé");
  }
  await getDossierById(companyId, targetId, source.espace);
  if (await estDescendant(companyId, targetId, sourceId)) {
    throw httpError(400, "Impossible de déplacer un dossier dans l’un de ses sous-dossiers");
  }

  const enfants = await many(
    `SELECT id, nom FROM document_dossiers WHERE company_id = ? AND parent_id = ?`,
    [companyId, Number(sourceId)],
  );
  for (const enfant of enfants) {
    const conflit = await siblingId(companyId, enfant.nom, targetId, source.espace);
    if (conflit) throw httpError(409, `Le dossier « ${enfant.nom} » existe déjà à cet endroit`);
  }

  await run(
    `UPDATE document_fichiers
     SET dossier_id = ?, updated_at = CURRENT_TIMESTAMP
     WHERE dossier_id = ? AND company_id = ?`,
    [Number(targetId), Number(sourceId), companyId],
  );
  await run(
    `UPDATE document_dossiers
     SET parent_id = ?, updated_at = CURRENT_TIMESTAMP
     WHERE parent_id = ? AND company_id = ?`,
    [Number(targetId), Number(sourceId), companyId],
  );
  await run(
    `DELETE FROM document_dossiers WHERE id = ? AND company_id = ?`,
    [Number(sourceId), companyId],
  );
  return getDossierById(companyId, targetId, source.espace);
}

export async function listFichiers(companyId, dossierId, espace = null) {
  await getDossierById(companyId, dossierId, espace);
  const rows = await many(
    `SELECT * FROM document_fichiers
     WHERE company_id = ? AND dossier_id = ?
     ORDER BY id ASC`,
    [companyId, Number(dossierId)],
  );
  return rows.map(mapFichierRow);
}

function normalizeFichierInput(input) {
  const nom = sanitizeFileName(input?.nom);
  if (!nom) throw httpError(400, "Nom du fichier requis");
  const { url, mimeType } = validateDocumentSource(
    input?.url || input?.dataUrl,
    { declaredType: input?.mimeType, fileName: nom },
  );
  return { nom, url, mimeType };
}

export async function createFichiers(companyId, dossierId, items, espace = null) {
  await getDossierById(companyId, dossierId, espace);
  const list = Array.isArray(items) ? items : items ? [items] : [];
  if (!list.length) throw httpError(400, "Aucun fichier à enregistrer");
  if (list.length > MAX_FILES_PER_UPLOAD) {
    throw httpError(400, `${MAX_FILES_PER_UPLOAD} fichiers maximum par envoi`);
  }
  const inputs = list.map(normalizeFichierInput);

  return tx(async (db) => {
    const created = [];
    for (const { nom, url, mimeType } of inputs) {
      const { id } = await db.run(
        `INSERT INTO document_fichiers (company_id, dossier_id, nom, mime_type, url)
         VALUES (?, ?, ?, ?, ?)`,
        [companyId, Number(dossierId), nom, mimeType, url],
      );
      created.push(
        mapFichierRow(
          await db.one(`SELECT * FROM document_fichiers WHERE id = ?`, [id]),
        ),
      );
    }
    return created;
  });
}

async function getFichierInDossier(companyId, dossierId, fichierId, espace = null) {
  await getDossierById(companyId, dossierId, espace);
  const row = await one(
    `SELECT * FROM document_fichiers
     WHERE id = ? AND dossier_id = ? AND company_id = ?`,
    [Number(fichierId), Number(dossierId), companyId],
  );
  if (!row) throw httpError(404, "Fichier introuvable dans ce dossier");
  return row;
}

export async function renameFichier(companyId, dossierId, fichierId, nom, espace = null) {
  const trimmed = sanitizeFileName(nom);
  if (!trimmed) throw httpError(400, "Nom du fichier requis");
  await getFichierInDossier(companyId, dossierId, fichierId, espace);

  await run(
    `UPDATE document_fichiers
     SET nom = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND dossier_id = ? AND company_id = ?`,
    [trimmed, Number(fichierId), Number(dossierId), companyId],
  );
  return mapFichierRow(
    await one(`SELECT * FROM document_fichiers WHERE id = ?`, [
      Number(fichierId),
    ]),
  );
}

export async function deleteFichier(companyId, dossierId, fichierId, espace = null) {
  await getFichierInDossier(companyId, dossierId, fichierId, espace);
  await run(
    `UPDATE contrats
     SET fichier_id = NULL, fichier_nom = NULL, updated_at = CURRENT_TIMESTAMP
     WHERE company_id = ? AND fichier_id = ?`,
    [companyId, Number(fichierId)],
  );
  await run(
    `DELETE FROM document_fichiers
     WHERE id = ? AND dossier_id = ? AND company_id = ?`,
    [Number(fichierId), Number(dossierId), companyId],
  );
  return { ok: true };
}

export async function moveFichiers(companyId, sourceId, fichierIds, targetId, espace = null) {
  if (Number(sourceId) === Number(targetId)) {
    throw httpError(400, "Dossier source et cible identiques");
  }
  const source = await getDossierById(companyId, sourceId, espace);
  await getDossierById(companyId, targetId, source.espace);

  const ids = [
    ...new Set(
      (Array.isArray(fichierIds) ? fichierIds : [])
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0),
    ),
  ];
  if (!ids.length) throw httpError(400, "Aucun fichier à déplacer");
  if (ids.length > 100) throw httpError(400, "100 fichiers maximum par déplacement");

  const placeholders = ids.map(() => "?").join(", ");
  const rows = await many(
    `SELECT id FROM document_fichiers
     WHERE company_id = ? AND dossier_id = ? AND id IN (${placeholders})`,
    [companyId, Number(sourceId), ...ids],
  );
  if (rows.length !== ids.length) {
    throw httpError(404, "Un fichier est introuvable dans ce dossier");
  }

  await run(
    `UPDATE document_fichiers
     SET dossier_id = ?, updated_at = CURRENT_TIMESTAMP
     WHERE company_id = ? AND dossier_id = ? AND id IN (${placeholders})`,
    [Number(targetId), companyId, Number(sourceId), ...ids],
  );
  return { ok: true, moved: ids.length };
}

function lireDetails(value) {
  if (!value) return {};
  if (typeof value === "object") return value;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function departementEmploye(companyId, employeId) {
  const id = Number(employeId);
  if (!Number.isInteger(id) || id <= 0) return "";
  const row = await one(
    `SELECT departement FROM employes
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [id, companyId],
  );
  return nomDossierDepartement(row?.departement);
}

export async function dossierPourContratEmploye(companyId, partieId) {
  const root = await ensureDossierNom(companyId, CONTRATS_DOSSIER, null, ESPACE_ADMIN);
  const departement = await departementEmploye(companyId, partieId);
  if (!departement) return root;
  return ensureDossierNom(companyId, departement, root.id, ESPACE_ADMIN);
}

export async function dossierPourContrat(companyId, { type, partieId, statut, clos } = {}) {
  const ferme = clos === true || contratEstClos(statut);
  if (!ferme) {
    if (type === "Employé") return dossierPourContratEmploye(companyId, partieId);
    return ensureDossierNom(companyId, CONTRATS_DOSSIER, null, ESPACE_ADMIN);
  }
  const annee = String(new Date().getFullYear());
  const archives = await ensureDossierNom(companyId, ARCHIVES_DOSSIER, null, ESPACE_ADMIN);
  const contrats = await ensureDossierNom(companyId, CONTRATS_DOSSIER, archives.id, ESPACE_ADMIN);
  let parent = contrats;
  if (type === "Employé") {
    const departement = await departementEmploye(companyId, partieId);
    if (departement) parent = await ensureDossierNom(companyId, departement, contrats.id, ESPACE_ADMIN);
  }
  return ensureDossierNom(companyId, annee, parent.id, ESPACE_ADMIN);
}

export async function deplacerFichierContrat(companyId, fichierId, contrat, { clos } = {}) {
  if (!fichierId || !contrat) return null;
  const cible = await dossierPourContrat(companyId, {
    type: contrat.type,
    partieId: contrat.details?.partieId,
    statut: contrat.statut,
    clos,
  });
  await run(
    `UPDATE document_fichiers
     SET dossier_id = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [cible.id, Number(fichierId), companyId],
  );
  return cible;
}

async function contratsEmploye(companyId, employeId) {
  const rows = await many(
    `SELECT id, fichier_id, details, statut FROM contrats
     WHERE company_id = ? AND type = 'Employé' AND deleted_at IS NULL
       AND fichier_id IS NOT NULL
       AND statut NOT IN ('Expiré', 'Résilié')`,
    [companyId],
  );
  return rows.filter(
    (row) => String(lireDetails(row.details).partieId || "") === String(employeId),
  );
}

export async function rangerContratsEmploye(companyId, employeId) {
  const cible = await dossierPourContratEmploye(companyId, employeId);
  const rows = await contratsEmploye(companyId, employeId);
  for (const row of rows) {
    await run(
      `UPDATE document_fichiers
       SET dossier_id = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND company_id = ?`,
      [cible.id, Number(row.fichier_id), companyId],
    );
  }
  return { ok: true, moved: rows.length, dossierId: cible.id };
}

export async function classerContratsRacine(companyId) {
  const root = await ensureDossierNom(companyId, CONTRATS_DOSSIER, null, ESPACE_ADMIN);
  const rows = await many(
    `SELECT c.details, f.id AS fichier_id
     FROM contrats c
     JOIN document_fichiers f ON f.id = c.fichier_id AND f.company_id = c.company_id
     WHERE c.company_id = ? AND c.type = 'Employé' AND c.deleted_at IS NULL
       AND c.statut NOT IN ('Expiré', 'Résilié')
       AND c.fichier_id IS NOT NULL AND f.dossier_id = ?`,
    [companyId, root.id],
  );
  for (const row of rows) {
    const partieId = lireDetails(row.details).partieId;
    if (!partieId) continue;
    const cible = await dossierPourContratEmploye(companyId, partieId);
    if (Number(cible.id) === Number(root.id)) continue;
    await run(
      `UPDATE document_fichiers
       SET dossier_id = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND company_id = ?`,
      [cible.id, Number(row.fichier_id), companyId],
    );
  }
}

function dateDuJour() {
  const now = new Date();
  const mois = String(now.getMonth() + 1).padStart(2, "0");
  const jour = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${mois}-${jour}`;
}

function idsPositifs(values) {
  return [
    ...new Set(
      (Array.isArray(values) ? values : [])
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0),
    ),
  ];
}

async function dossierArchiveDepuisChemin(companyId, chemin, espace) {
  const zone = normaliserEspace(espace);
  const archives = await ensureDossierNom(companyId, ARCHIVES_DOSSIER, null, zone);
  let parentId = archives.id;
  for (const item of chemin) {
    const dossier = await ensureDossierNom(companyId, item.nom, parentId, zone);
    parentId = dossier.id;
  }
  const annee = await ensureDossierNom(companyId, dateDuJour().slice(0, 4), parentId, zone);
  return annee.id;
}

async function cloturerContratsDesFichiers(companyId, fichierIds) {
  if (!fichierIds.length) return 0;
  const placeholders = fichierIds.map(() => "?").join(", ");
  const rows = await many(
    `SELECT id, expire_le FROM contrats
     WHERE company_id = ? AND deleted_at IS NULL
       AND fichier_id IN (${placeholders})
       AND statut NOT IN ('Expiré', 'Résilié')`,
    [companyId, ...fichierIds],
  );
  const aujourdHui = dateDuJour();
  for (const row of rows) {
    const echeance = String(row.expire_le || "").slice(0, 10);
    const statut = echeance && echeance <= aujourdHui ? "Expiré" : "Résilié";
    await run(
      `UPDATE contrats
       SET statut = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
      [statut, row.id, companyId],
    );
  }
  return rows.length;
}

async function fichiersDansArbre(companyId, dossierId) {
  const ids = [];
  const pile = [Number(dossierId)];
  const vus = new Set();
  while (pile.length) {
    const id = pile.pop();
    if (!id || vus.has(id)) continue;
    vus.add(id);
    const fichiers = await many(
      `SELECT id FROM document_fichiers WHERE company_id = ? AND dossier_id = ?`,
      [companyId, id],
    );
    ids.push(...fichiers.map((fichier) => fichier.id));
    const enfants = await many(
      `SELECT id FROM document_dossiers WHERE company_id = ? AND parent_id = ?`,
      [companyId, id],
    );
    enfants.forEach((enfant) => pile.push(enfant.id));
  }
  return ids;
}

export async function archiverFichiers(companyId, fichierIds, espace = null) {
  const ids = idsPositifs(fichierIds);
  if (!ids.length) throw httpError(400, "Aucun fichier à archiver");
  if (ids.length > 100) throw httpError(400, "100 fichiers maximum par archivage");
  const placeholders = ids.map(() => "?").join(", ");
  const rows = await many(
    `SELECT id, dossier_id FROM document_fichiers
     WHERE company_id = ? AND id IN (${placeholders})`,
    [companyId, ...ids],
  );
  if (rows.length !== ids.length) throw httpError(404, "Fichier introuvable");

  let moved = 0;
  for (const row of rows) {
    const dossier = await getDossierById(companyId, row.dossier_id, espace);
    if (await estDansArchives(companyId, row.dossier_id)) continue;
    const chemin = await cheminDossier(companyId, row.dossier_id);
    const cibleId = await dossierArchiveDepuisChemin(companyId, chemin, dossier.espace);
    if (Number(cibleId) === Number(row.dossier_id)) continue;
    await run(
      `UPDATE document_fichiers
       SET dossier_id = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND company_id = ?`,
      [cibleId, row.id, companyId],
    );
    moved += 1;
  }
  const clos = await cloturerContratsDesFichiers(companyId, ids);
  return { ok: true, moved, clos };
}

export async function archiverDossier(companyId, dossierId, espace = null) {
  const dossier = await getDossierById(companyId, dossierId, espace);
  if (estNomArchives(dossier.chemin?.[0]?.nom)) {
    throw httpError(400, "Ce dossier est déjà dans les archives");
  }
  const ids = await fichiersDansArbre(companyId, dossier.id);
  if (!ids.length) throw httpError(400, "Ce dossier ne contient aucun fichier à archiver");
  return archiverFichiers(companyId, ids, dossier.espace);
}

export async function replaceCompanyDocuments(companyId, { dossiers, fichiers }) {
  await tx(async (db) => {
    await db.run(`DELETE FROM document_fichiers WHERE company_id = ?`, [
      companyId,
    ]);
    await db.run(`DELETE FROM document_dossiers WHERE company_id = ?`, [
      companyId,
    ]);
    for (const d of dossiers || []) {
      await db.run(
        `INSERT INTO document_dossiers (id, company_id, nom, espace) VALUES (?, ?, ?, ?)`,
        [d.id, companyId, d.nom, normaliserEspace(d.espace)],
      );
    }
    for (const f of fichiers || []) {
      await db.run(
        `INSERT INTO document_fichiers (id, company_id, dossier_id, nom, mime_type, url)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          f.id,
          companyId,
          f.dossierId,
          f.nom,
          f.mimeType || "application/pdf",
          f.url,
        ],
      );
    }
  });
}
