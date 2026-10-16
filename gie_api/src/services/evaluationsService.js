import { many, one, run, tx } from "../db/client.js";

export const STATUTS_EVALUATION = [
  "Terminé",
  "En attente",
  "En cours",
  "À faire",
];

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export function mapEvaluationRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    employeId: row.employe_id,
    employe: row.employe || "",
    departement: row.departement || "",
    campagne: row.campagne || "",
    scoreGlobal: row.score_global || "",
    manager: row.manager || "",
    dateEvaluation: row.date_evaluation || "",
    statut: row.statut || "En attente",
    commentaires: row.commentaires || "",
  };
}

function evaluationBaseQuery() {
  return `SELECT * FROM evaluations WHERE deleted_at IS NULL`;
}

function normalizePayload(payload = {}, existing = null) {
  return {
    employeId:
      payload.employeId !== undefined
        ? Number(payload.employeId)
        : Number(existing?.employeId),
    employe: String(payload.employe || existing?.employe || "").trim(),
    departement: String(
      payload.departement || existing?.departement || "",
    ).trim(),
    campagne: String(payload.campagne || existing?.campagne || "").trim(),
    scoreGlobal: String(
      payload.scoreGlobal || existing?.scoreGlobal || "",
    ).trim(),
    manager: String(payload.manager || existing?.manager || "").trim(),
    dateEvaluation: String(
      payload.dateEvaluation || existing?.dateEvaluation || "",
    ).trim(),
    statut: payload.statut || existing?.statut || "En attente",
    commentaires: String(
      payload.commentaires || existing?.commentaires || "",
    ).trim(),
  };
}

export async function listEvaluations(companyId) {
  const rows = await many(
    `${evaluationBaseQuery()} AND company_id = ?
     ORDER BY created_at DESC, id DESC`,
    [companyId],
  );
  return rows.map(mapEvaluationRow);
}

export async function getEvaluationById(id, companyId) {
  const row = await one(
    `${evaluationBaseQuery()} AND id = ? AND company_id = ?`,
    [Number(id), companyId],
  );
  return mapEvaluationRow(row);
}

export async function createEvaluation(companyId, payload) {
  const fields = normalizePayload(payload);
  if (!fields.employeId) {
    throw httpError(400, "L'employé est requis");
  }
  if (!fields.employe) {
    throw httpError(400, "Le nom de l'employé est requis");
  }
  if (!fields.campagne) {
    throw httpError(400, "La campagne est requise");
  }

  const { id } = await run(
    `INSERT INTO evaluations (
      company_id, employe_id, employe, departement, campagne,
      score_global, manager, date_evaluation, statut, commentaires
    ) VALUES (
      @companyId, @employeId, @employe, @departement, @campagne,
      @scoreGlobal, @manager, @dateEvaluation, @statut, @commentaires
    )`,
    {
      companyId,
      employeId: fields.employeId,
      employe: fields.employe,
      departement: fields.departement || null,
      campagne: fields.campagne,
      scoreGlobal: fields.scoreGlobal || null,
      manager: fields.manager || null,
      dateEvaluation: fields.dateEvaluation || null,
      statut: fields.statut,
      commentaires: fields.commentaires || null,
    },
  );

  return getEvaluationById(id, companyId);
}

export async function updateEvaluation(id, companyId, payload) {
  const existing = await getEvaluationById(id, companyId);
  if (!existing) throw httpError(404, "Évaluation introuvable");

  const fields = normalizePayload(payload, existing);
  if (!fields.employe) {
    throw httpError(400, "Le nom de l'employé est requis");
  }
  if (!fields.campagne) {
    throw httpError(400, "La campagne est requise");
  }

  await run(
    `UPDATE evaluations SET
      employe_id = @employeId,
      employe = @employe,
      departement = @departement,
      campagne = @campagne,
      score_global = @scoreGlobal,
      manager = @manager,
      date_evaluation = @dateEvaluation,
      statut = @statut,
      commentaires = @commentaires,
      updated_at = CURRENT_TIMESTAMP
     WHERE id = @id AND company_id = @companyId AND deleted_at IS NULL`,
    {
      id: Number(id),
      companyId,
      employeId: fields.employeId || existing.employeId,
      employe: fields.employe,
      departement: fields.departement || null,
      campagne: fields.campagne,
      scoreGlobal: fields.scoreGlobal || null,
      manager: fields.manager || null,
      dateEvaluation: fields.dateEvaluation || null,
      statut: fields.statut,
      commentaires: fields.commentaires || null,
    },
  );

  return getEvaluationById(id, companyId);
}

export async function deleteEvaluation(id, companyId) {
  const existing = await getEvaluationById(id, companyId);
  if (!existing) throw httpError(404, "Évaluation introuvable");

  await run(
    `UPDATE evaluations
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [Number(id), companyId],
  );

  return { id: Number(id), deleted: true };
}

export async function replaceCompanyEvaluations(companyId, evaluations) {
  const list = Array.isArray(evaluations) ? evaluations : [];

  await tx(async (db) => {
    await db.run(`DELETE FROM evaluations WHERE company_id = ?`, [companyId]);

    for (const item of list) {
      await db.run(
        `INSERT INTO evaluations (
          id, company_id, employe_id, employe, departement, campagne,
          score_global, manager, date_evaluation, statut, commentaires
        ) VALUES (
          @id, @companyId, @employeId, @employe, @departement, @campagne,
          @scoreGlobal, @manager, @dateEvaluation, @statut, @commentaires
        )`,
        {
          id: item.id,
          companyId,
          employeId: item.employeId,
          employe: item.employe,
          departement: item.departement || null,
          campagne: item.campagne || "T2-2025",
          scoreGlobal: item.scoreGlobal || null,
          manager: item.manager || null,
          dateEvaluation: item.dateEvaluation || null,
          statut: item.statut || "En attente",
          commentaires: item.commentaires || null,
        },
      );
    }
  });

  return listEvaluations(companyId);
}
