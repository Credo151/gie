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

export function mapDossierRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    nom: row.nom,
    fichiers: Number(row.fichiers_count ?? row.fichiers ?? 0),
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
    `SELECT d.*,
      (SELECT COUNT(*) FROM document_fichiers f
        WHERE f.dossier_id = d.id AND f.company_id = d.company_id) AS fichiers_count
     FROM document_dossiers d
     WHERE d.id = ? AND d.company_id = ?`,
    [Number(id), companyId],
  );
}

export async function listDossiers(companyId) {
  const rows = await many(
    `SELECT d.*,
      (SELECT COUNT(*) FROM document_fichiers f
        WHERE f.dossier_id = d.id AND f.company_id = d.company_id) AS fichiers_count
     FROM document_dossiers d
     WHERE d.company_id = ?
     ORDER BY d.id ASC`,
    [companyId],
  );
  return rows.map(mapDossierRow);
}

export async function getDossierById(companyId, id) {
  const row = await getDossierRow(companyId, id);
  if (!row) throw httpError(404, "Dossier introuvable");
  return mapDossierRow(row);
}

export async function createDossier(companyId, nom) {
  const trimmed = String(nom || "").trim();
  if (!trimmed) throw httpError(400, "Nom du dossier requis");

  const { id } = await run(
    `INSERT INTO document_dossiers (company_id, nom) VALUES (?, ?)`,
    [companyId, trimmed],
  );
  return getDossierById(companyId, id);
}

export async function renameDossier(companyId, id, nom) {
  const trimmed = String(nom || "").trim();
  if (!trimmed) throw httpError(400, "Nom du dossier requis");
  await getDossierById(companyId, id);

  await run(
    `UPDATE document_dossiers
     SET nom = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [trimmed, Number(id), companyId],
  );
  return getDossierById(companyId, id);
}

export async function deleteDossier(companyId, id) {
  await getDossierById(companyId, id);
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

export async function moveDossierContent(companyId, sourceId, targetId) {
  if (Number(sourceId) === Number(targetId)) {
    throw httpError(400, "Dossier source et cible identiques");
  }
  await getDossierById(companyId, sourceId);
  await getDossierById(companyId, targetId);

  await run(
    `UPDATE document_fichiers
     SET dossier_id = ?, updated_at = CURRENT_TIMESTAMP
     WHERE dossier_id = ? AND company_id = ?`,
    [Number(targetId), Number(sourceId), companyId],
  );
  await deleteDossier(companyId, sourceId);
  return getDossierById(companyId, targetId);
}

export async function listFichiers(companyId, dossierId) {
  await getDossierById(companyId, dossierId);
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

export async function createFichiers(companyId, dossierId, items) {
  await getDossierById(companyId, dossierId);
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

async function getFichierInDossier(companyId, dossierId, fichierId) {
  await getDossierById(companyId, dossierId);
  const row = await one(
    `SELECT * FROM document_fichiers
     WHERE id = ? AND dossier_id = ? AND company_id = ?`,
    [Number(fichierId), Number(dossierId), companyId],
  );
  if (!row) throw httpError(404, "Fichier introuvable dans ce dossier");
  return row;
}

export async function renameFichier(companyId, dossierId, fichierId, nom) {
  const trimmed = sanitizeFileName(nom);
  if (!trimmed) throw httpError(400, "Nom du fichier requis");
  await getFichierInDossier(companyId, dossierId, fichierId);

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

export async function deleteFichier(companyId, dossierId, fichierId) {
  await getFichierInDossier(companyId, dossierId, fichierId);
  await run(
    `DELETE FROM document_fichiers
     WHERE id = ? AND dossier_id = ? AND company_id = ?`,
    [Number(fichierId), Number(dossierId), companyId],
  );
  return { ok: true };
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
        `INSERT INTO document_dossiers (id, company_id, nom) VALUES (?, ?, ?)`,
        [d.id, companyId, d.nom],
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
