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

const sharedClient = { many, one, run };

function todayIso() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function parsePromoNumber(raw) {
  if (raw == null || raw === "") return 0;
  const cleaned = String(raw).replace(/\s+/g, "").replace(/,/g, ".").replace(/[^\d.-]/g, "");
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function parsePromoExpireIso(raw) {
  const s = String(raw || "").trim();
  if (!s || s === "—") return null;
  let y;
  let m;
  let d;
  let match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) {
    [, y, m, d] = match;
  } else {
    match = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (!match) return null;
    [, d, m, y] = match;
  }
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    return null;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseMinAchat(conditionsRaw) {
  const s = String(conditionsRaw || "").trim();
  if (!s) return 0;
  const match = s.match(/(?:min(?:imum)?|>\s*=?\s*|à partir de)\s*([\d\s.,]+)/i);
  if (!match) return 0;
  return Math.max(0, parsePromoNumber(match[1]));
}

export function computePromoRabais(row, baseBrut) {
  const brut = Math.max(0, Number(baseBrut) || 0);
  const typeStr = String(row?.type || "").trim();
  const valStr = String(row?.valeur || "").trim();
  const valNum = parsePromoNumber(valStr);
  if (typeStr === "%" || valStr.includes("%")) {
    const pct = Math.min(100, Math.max(0, valNum));
    return Math.round(brut * (pct / 100) * 100) / 100;
  }
  return Math.min(brut, Math.max(0, Math.round(valNum * 100) / 100));
}

export function mapCodePromoRow(row) {
  if (!row) return null;
  const count = Number(row.utilisations_count || 0);
  const max = Number(row.utilisations_max || 0);
  const expireIso = parsePromoExpireIso(row.expire_at);
  const expiredByDate = Boolean(expireIso && expireIso < todayIso());
  const exhausted = max > 0 && count >= max;
  const statutEffectif =
    row.statut && row.statut !== "Actif"
      ? row.statut
      : expiredByDate || exhausted
        ? "Expiré"
        : "Actif";
  return {
    id: row.id,
    code: row.code,
    description: row.description || "",
    type: row.type || "%",
    valeur: row.valeur || "",
    conditions: row.conditions || "",
    cible: row.cible || "",
    expireAt: row.expire_at || "",
    expireIso,
    utilisations: `${count}/${max}`,
    utilisationsCount: count,
    utilisationsMax: max,
    statut: statutEffectif,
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

/**
 * Vérifie qu'un code promo existe, est actif, non expiré, sous son plafond et respecte
 * un éventuel minimum d'achat, puis calcule le rabais correspondant sur `baseBrut`.
 */
export async function evaluateCodePromo(
  companyId,
  codeRaw,
  { baseBrut = 0, asOfIso = todayIso(), checkMinAchat = true, db = sharedClient } = {},
) {
  const code = String(codeRaw || "").trim().toUpperCase();
  if (!code) return null;

  const row = await db.one(
    `SELECT * FROM codes_promo
     WHERE company_id = ? AND UPPER(code) = ? AND deleted_at IS NULL`,
    [companyId, code],
  );
  if (!row) throw httpError(400, `Code promo « ${code} » introuvable.`);

  if (row.statut && row.statut !== "Actif") {
    throw httpError(400, `Le code promo « ${row.code} » n'est plus actif.`);
  }
  const expireIso = parsePromoExpireIso(row.expire_at);
  if (expireIso && expireIso < asOfIso) {
    throw httpError(400, `Le code promo « ${row.code} » a expiré (${row.expire_at}).`);
  }
  const count = Number(row.utilisations_count || 0);
  const max = Number(row.utilisations_max || 0);
  if (max > 0 && count >= max) {
    throw httpError(
      400,
      `Le code promo « ${row.code} » a atteint sa limite d'utilisation (${count}/${max}).`,
    );
  }
  const minAchat = parseMinAchat(row.conditions);
  if (checkMinAchat && minAchat > 0 && Number(baseBrut || 0) + 0.009 < minAchat) {
    throw httpError(
      400,
      `Montant insuffisant pour le code « ${row.code} » (minimum requis : ${minAchat}).`,
    );
  }

  const rabaisMontant = computePromoRabais(row, baseBrut);
  return {
    promo: mapCodePromoRow(row),
    code: row.code,
    rabaisMontant,
    minAchat,
  };
}

/** Incrémente l'utilisation d'un code promo lors de l'émission d'une facture (dans `tx`). */
export async function consumeCodePromo(db, companyId, promoId) {
  const row = await db.one(
    `SELECT * FROM codes_promo WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [Number(promoId), companyId],
  );
  if (!row) throw httpError(400, "Code promo introuvable.");
  const count = Number(row.utilisations_count || 0);
  const max = Number(row.utilisations_max || 0);
  if (max > 0 && count >= max) {
    throw httpError(
      400,
      `Le code promo « ${row.code} » a atteint sa limite d'utilisation (${count}/${max}).`,
    );
  }
  const nextCount = count + 1;
  const nextStatut = max > 0 && nextCount >= max ? "Expiré" : row.statut || "Actif";
  await db.run(
    `UPDATE codes_promo
     SET utilisations_count = ?, statut = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [nextCount, nextStatut, row.id, companyId],
  );
}
