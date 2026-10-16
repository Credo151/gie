import { many, one, run, tx } from "../db/client.js";

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export function mapDepartementRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    nom: row.nom,
    description: row.description || "",
    responsableId: row.responsable_id ?? null,
    responsableName: row.responsable_name || "",
    statut: row.statut || "Actif",
    dateCreation: row.date_creation || "",
    budgetAnnuel: row.budget_annuel || "",
  };
}

function departementBaseQuery() {
  return `SELECT * FROM departements WHERE deleted_at IS NULL`;
}

async function resolveResponsable(companyId, payload) {
  const responsableId = payload.responsableId
    ? Number(payload.responsableId)
    : null;

  if (responsableId) {
    const emp = await one(
      `SELECT id, full_name FROM employes
       WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
      [responsableId, companyId],
    );
    if (!emp) throw httpError(400, "Responsable introuvable");
    return {
      responsableId: emp.id,
      responsableName: String(payload.responsableName || emp.full_name || "").trim(),
    };
  }

  return {
    responsableId: null,
    responsableName: String(payload.responsableName || "").trim(),
  };
}

async function nextDepartementCode(companyId) {
  const row = await one(
    `SELECT COUNT(*) AS count FROM departements
     WHERE company_id = ? AND deleted_at IS NULL`,
    [companyId],
  );
  const next = Number(row?.count || 0) + 1;
  return `DEPT-${String(next).padStart(3, "0")}`;
}

function normalizePayload(payload = {}) {
  return {
    code: String(payload.code || "").trim(),
    nom: String(payload.nom || "").trim(),
    description: String(payload.description || "").trim(),
    responsableId: payload.responsableId ?? null,
    responsableName: String(payload.responsableName || "").trim(),
    statut: payload.statut || "Actif",
    dateCreation:
      payload.dateCreation || new Date().toISOString().slice(0, 10),
    budgetAnnuel: String(payload.budgetAnnuel || "").trim(),
  };
}

export async function listDepartements(companyId) {
  const rows = await many(
    `${departementBaseQuery()} AND company_id = ?
     ORDER BY created_at DESC, id DESC`,
    [companyId],
  );
  return rows.map(mapDepartementRow);
}

export async function getDepartementById(id, companyId) {
  const row = await one(
    `${departementBaseQuery()} AND id = ? AND company_id = ?`,
    [Number(id), companyId],
  );
  return mapDepartementRow(row);
}

export async function createDepartement(companyId, payload) {
  const fields = normalizePayload(payload);

  if (!fields.nom) throw httpError(400, "Le nom du département est requis");

  const code = fields.code || (await nextDepartementCode(companyId));
  const responsable = await resolveResponsable(companyId, fields);

  const { id } = await run(
    `INSERT INTO departements (
      company_id, code, nom, description, responsable_id, responsable_name,
      statut, date_creation, budget_annuel
    ) VALUES (
      @companyId, @code, @nom, @description, @responsableId, @responsableName,
      @statut, @dateCreation, @budgetAnnuel
    )`,
    {
      companyId,
      code,
      nom: fields.nom,
      description: fields.description || null,
      responsableId: responsable.responsableId,
      responsableName: responsable.responsableName || null,
      statut: fields.statut,
      dateCreation: fields.dateCreation,
      budgetAnnuel: fields.budgetAnnuel || null,
    },
  );

  return getDepartementById(id, companyId);
}

export async function updateDepartement(id, companyId, payload) {
  const deptId = Number(id);
  const existing = await getDepartementById(deptId, companyId);
  if (!existing) throw httpError(404, "Département introuvable");

  const incoming = normalizePayload({ ...existing, ...payload });
  if (!incoming.nom) throw httpError(400, "Le nom du département est requis");

  const responsable = await resolveResponsable(companyId, incoming);
  const code = incoming.code || existing.code;

  await run(
    `UPDATE departements SET
      code = @code,
      nom = @nom,
      description = @description,
      responsable_id = @responsableId,
      responsable_name = @responsableName,
      statut = @statut,
      date_creation = @dateCreation,
      budget_annuel = @budgetAnnuel,
      updated_at = CURRENT_TIMESTAMP
     WHERE id = @id AND company_id = @companyId AND deleted_at IS NULL`,
    {
      id: deptId,
      companyId,
      code,
      nom: incoming.nom,
      description: incoming.description || null,
      responsableId: responsable.responsableId,
      responsableName: responsable.responsableName || null,
      statut: incoming.statut,
      dateCreation: incoming.dateCreation,
      budgetAnnuel: incoming.budgetAnnuel || null,
    },
  );

  return getDepartementById(deptId, companyId);
}

export async function deleteDepartement(id, companyId) {
  const deptId = Number(id);
  const existing = await getDepartementById(deptId, companyId);
  if (!existing) throw httpError(404, "Département introuvable");

  await run(
    `UPDATE departements
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [deptId, companyId],
  );

  return { id: deptId, deleted: true };
}

export async function replaceCompanyDepartements(companyId, departements) {
  const list = Array.isArray(departements) ? departements : [];

  await tx(async (db) => {
    await db.run(`DELETE FROM departements WHERE company_id = ?`, [companyId]);

    for (const dept of list) {
      await db.run(
        `INSERT INTO departements (
          id, company_id, code, nom, description, responsable_id, responsable_name,
          statut, date_creation, budget_annuel
        ) VALUES (
          @id, @companyId, @code, @nom, @description, @responsableId, @responsableName,
          @statut, @dateCreation, @budgetAnnuel
        )`,
        {
          id: dept.id,
          companyId,
          code: dept.code || `DEPT-${String(dept.id).padStart(3, "0")}`,
          nom: dept.nom,
          description: dept.description || null,
          responsableId: dept.responsableId ?? null,
          responsableName: dept.responsableName || null,
          statut: dept.statut || "Actif",
          dateCreation: dept.dateCreation || null,
          budgetAnnuel: dept.budgetAnnuel || null,
        },
      );
    }
  });

  return listDepartements(companyId);
}
