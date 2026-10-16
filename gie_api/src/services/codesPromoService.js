import { many, one, run, tx } from "../db/client.js";

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function parseUtilisationsMax(value) {
  if (value == null || value === "") return 0;
  const raw = String(value).trim();
  if (raw.includes("/")) {
    const parts = raw.split("/");
    const max = Number(parts[1]);
    return Number.isFinite(max) ? max : 0;
  }
  const n = Number(raw.replace(/\D/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function parseUtilisationsCount(value, fallback = 0) {
  if (value == null || value === "") return fallback;
  const raw = String(value).trim();
  if (raw.includes("/")) {
    const parts = raw.split("/");
    const count = Number(parts[0]);
    return Number.isFinite(count) ? count : fallback;
  }
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export function mapCodePromoRow(row) {
  if (!row) return null;
  const count = Number(row.utilisations_count || 0);
  const max = Number(row.utilisations_max || 0);
  return {
    id: row.id,
    code: row.code,
    description: row.description || "",
    type: row.type || "%",
    valeur: row.valeur || "",
    conditions: row.conditions || "",
    cible: row.cible || "",
    expireAt: row.expire_at || "",
    utilisations: `${count}/${max}`,
    utilisationsCount: count,
    utilisationsMax: max,
    statut: row.statut || "Actif",
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

function normalizePayload(payload = {}, existing = {}) {
  const utilisationsSource =
    payload.utilisations ??
    payload.maxUses ??
    (payload.utilisationsMax != null
      ? `${payload.utilisationsCount ?? existing.utilisationsCount ?? 0}/${payload.utilisationsMax}`
      : null);

  return {
    code: String(payload.code ?? existing.code ?? "")
      .trim()
      .toUpperCase(),
    description: String(
      payload.description ?? existing.description ?? "",
    ).trim(),
    type: String(payload.type ?? existing.type ?? "%").trim() || "%",
    valeur: String(payload.valeur ?? existing.valeur ?? "").trim(),
    conditions: String(
      payload.conditions ?? payload.minAchat ?? existing.conditions ?? "",
    ).trim(),
    cible: String(payload.cible ?? existing.cible ?? "").trim(),
    expireAt: String(payload.expireAt ?? existing.expireAt ?? "").trim(),
    utilisationsCount: parseUtilisationsCount(
      utilisationsSource,
      Number(payload.utilisationsCount ?? existing.utilisationsCount ?? 0),
    ),
    utilisationsMax: parseUtilisationsMax(
      utilisationsSource ??
        payload.utilisationsMax ??
        existing.utilisationsMax ??
        0,
    ),
    statut: String(payload.statut ?? existing.statut ?? "Actif").trim(),
  };
}

function promoParams(fields, extra = {}) {
  return {
    ...extra,
    code: fields.code,
    description: fields.description || null,
    type: fields.type,
    valeur: fields.valeur,
    conditions: fields.conditions || null,
    cible: fields.cible || null,
    expireAt: fields.expireAt || null,
    utilisationsCount: fields.utilisationsCount,
    utilisationsMax: fields.utilisationsMax,
    statut: fields.statut || "Actif",
  };
}

export async function listCodesPromo(companyId) {
  const rows = await many(
    `SELECT * FROM codes_promo
     WHERE company_id = ? AND deleted_at IS NULL
     ORDER BY created_at DESC, id DESC`,
    [companyId],
  );
  return rows.map(mapCodePromoRow);
}

export async function getCodePromoById(id, companyId) {
  const row = await one(
    `SELECT * FROM codes_promo
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [Number(id), companyId],
  );
  return mapCodePromoRow(row);
}

export async function createCodePromo(companyId, payload) {
  const fields = normalizePayload(payload);

  if (!fields.code) throw httpError(400, "Le code promo est requis");

  const duplicate = await one(
    `SELECT id FROM codes_promo
     WHERE company_id = ? AND code = ? AND deleted_at IS NULL`,
    [companyId, fields.code],
  );
  if (duplicate) throw httpError(409, "Ce code promo existe déjà");

  const { id } = await run(
    `INSERT INTO codes_promo (
      company_id, code, description, type, valeur, conditions, cible,
      expire_at, utilisations_count, utilisations_max, statut
    ) VALUES (
      @companyId, @code, @description, @type, @valeur, @conditions, @cible,
      @expireAt, @utilisationsCount, @utilisationsMax, @statut
    )`,
    promoParams(fields, { companyId }),
  );

  return getCodePromoById(id, companyId);
}

export async function updateCodePromo(id, companyId, payload) {
  const promoId = Number(id);
  const existing = await getCodePromoById(promoId, companyId);
  if (!existing) throw httpError(404, "Code promo introuvable");

  const fields = normalizePayload(payload, existing);
  if (!fields.code) throw httpError(400, "Le code promo est requis");

  const duplicate = await one(
    `SELECT id FROM codes_promo
     WHERE company_id = ? AND code = ? AND id != ? AND deleted_at IS NULL`,
    [companyId, fields.code, promoId],
  );
  if (duplicate) throw httpError(409, "Ce code promo existe déjà");

  await run(
    `UPDATE codes_promo SET
      code = @code,
      description = @description,
      type = @type,
      valeur = @valeur,
      conditions = @conditions,
      cible = @cible,
      expire_at = @expireAt,
      utilisations_count = @utilisationsCount,
      utilisations_max = @utilisationsMax,
      statut = @statut,
      updated_at = CURRENT_TIMESTAMP
     WHERE id = @id AND company_id = @companyId AND deleted_at IS NULL`,
    { ...promoParams(fields, { id: promoId, companyId }), statut: fields.statut },
  );

  return getCodePromoById(promoId, companyId);
}

export async function deleteCodePromo(id, companyId) {
  const promoId = Number(id);
  const existing = await getCodePromoById(promoId, companyId);
  if (!existing) throw httpError(404, "Code promo introuvable");

  await run(
    `UPDATE codes_promo
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [promoId, companyId],
  );

  return { id: promoId, deleted: true };
}

export async function replaceCompanyCodesPromo(companyId, codes) {
  const list = Array.isArray(codes) ? codes : [];

  await tx(async (db) => {
    await db.run(`DELETE FROM codes_promo WHERE company_id = ?`, [companyId]);
    for (const item of list) {
      await db.run(
        `INSERT INTO codes_promo (
          id, company_id, code, description, type, valeur, conditions, cible,
          expire_at, utilisations_count, utilisations_max, statut
        ) VALUES (
          @id, @companyId, @code, @description, @type, @valeur, @conditions, @cible,
          @expireAt, @utilisationsCount, @utilisationsMax, @statut
        )`,
        promoParams(normalizePayload(item), { id: item.id, companyId }),
      );
    }
  });

  return listCodesPromo(companyId);
}
