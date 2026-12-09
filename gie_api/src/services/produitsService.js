import { many, one, run, tx } from "../db/client.js";

const MAX_IMAGE_CHARS = 2_000_000;
const STATUTS = new Set(["Actif", "Inactif"]);

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export function mapProduitRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    image: row.image_url || "",
    name: row.name || "",
    sku: row.sku || "",
    category: row.category || "",
    stock: Number(row.stock) || 0,
    price: row.price || "",
    status: row.status || "Actif",
    description: row.description || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizePayload(payload = {}, existing = {}) {
  const name = String(payload.name ?? existing.name ?? "").trim();
  if (!name) throw httpError(400, "Le nom du produit est requis");

  const statusRaw = String(payload.status ?? existing.status ?? "Actif").trim();
  const status = STATUTS.has(statusRaw) ? statusRaw : "Actif";

  const image = String(payload.image ?? payload.imageUrl ?? existing.image ?? "").trim();
  if (image.length > MAX_IMAGE_CHARS) {
    throw httpError(400, "Image trop volumineuse");
  }

  const stockRaw = payload.stock ?? existing.stock ?? 0;
  const stock = Number(stockRaw);
  if (!Number.isFinite(stock) || stock < 0) {
    throw httpError(400, "Stock invalide");
  }

  return {
    name,
    sku: String(payload.sku ?? existing.sku ?? "").trim(),
    category: String(payload.category ?? existing.category ?? "").trim(),
    stock: Math.floor(stock),
    price: String(payload.price ?? existing.price ?? "").trim(),
    status,
    description: String(payload.description ?? existing.description ?? "").trim(),
    image,
  };
}

export async function listProduits(companyId, filters = {}) {
  let sql = `SELECT * FROM produits
             WHERE company_id = ? AND deleted_at IS NULL`;
  const params = [Number(companyId)];

  if (filters.status && STATUTS.has(String(filters.status))) {
    sql += " AND status = ?";
    params.push(String(filters.status));
  }
  if (filters.category) {
    sql += " AND lower(category) = lower(?)";
    params.push(String(filters.category).trim());
  }
  if (filters.q) {
    sql += ` AND (
      lower(name) LIKE ? OR lower(sku) LIKE ? OR lower(category) LIKE ?
    )`;
    const like = `%${String(filters.q).trim().toLowerCase()}%`;
    params.push(like, like, like);
  }

  sql += " ORDER BY lower(name) ASC, id ASC";
  return (await many(sql, params)).map(mapProduitRow);
}

export async function getProduitById(id, companyId) {
  const row = await one(
    `SELECT * FROM produits
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [Number(id), Number(companyId)],
  );
  return mapProduitRow(row);
}

export async function createProduit(companyId, payload) {
  const fields = normalizePayload(payload);
  const result = await run(
    `INSERT INTO produits (
       company_id, name, sku, category, stock, price, status, description, image_url
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      Number(companyId),
      fields.name,
      fields.sku || null,
      fields.category || null,
      fields.stock,
      fields.price || null,
      fields.status,
      fields.description || null,
      fields.image || null,
    ],
  );
  return getProduitById(result.id, companyId);
}

export async function updateProduit(id, companyId, payload) {
  const existing = await getProduitById(id, companyId);
  if (!existing) throw httpError(404, "Produit introuvable");

  const fields = normalizePayload(payload, existing);
  await run(
    `UPDATE produits SET
       name = ?, sku = ?, category = ?, stock = ?, price = ?,
       status = ?, description = ?, image_url = ?,
       updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [
      fields.name,
      fields.sku || null,
      fields.category || null,
      fields.stock,
      fields.price || null,
      fields.status,
      fields.description || null,
      fields.image || null,
      Number(id),
      Number(companyId),
    ],
  );
  return getProduitById(id, companyId);
}

export async function deleteProduit(id, companyId) {
  const existing = await getProduitById(id, companyId);
  if (!existing) throw httpError(404, "Produit introuvable");
  await run(
    `UPDATE produits
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [Number(id), Number(companyId)],
  );
  return { id: Number(id), deleted: true };
}

export async function createProduitsBatch(companyId, items) {
  if (!Array.isArray(items) || !items.length) {
    throw httpError(400, "Aucun produit à importer");
  }
  const created = [];
  await tx(async (db) => {
    for (const item of items) {
      const fields = normalizePayload(item);
      const result = await db.run(
        `INSERT INTO produits (
           company_id, name, sku, category, stock, price, status, description, image_url
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          Number(companyId),
          fields.name,
          fields.sku || null,
          fields.category || null,
          fields.stock,
          fields.price || null,
          fields.status,
          fields.description || null,
          fields.image || null,
        ],
      );
      const row = await db.one(
        `SELECT * FROM produits WHERE id = ? AND company_id = ?`,
        [result.id, Number(companyId)],
      );
      created.push(mapProduitRow(row));
    }
  });
  return created;
}

export async function listCategories(companyId) {
  const rows = await many(
    `SELECT category AS name, COUNT(*) AS count
     FROM produits
     WHERE company_id = ? AND deleted_at IS NULL
       AND category IS NOT NULL AND trim(category) <> ''
     GROUP BY lower(category)
     ORDER BY lower(category) ASC`,
    [Number(companyId)],
  );
  return rows.map((row) => ({
    name: row.name,
    count: Number(row.count) || 0,
  }));
}

/** Remplace le catalogue produits d'une entreprise (seed). */
export async function replaceCompanyProduits(companyId, items) {
  await tx(async (db) => {
    await db.run(`DELETE FROM produits WHERE company_id = ?`, [Number(companyId)]);
    for (const item of items || []) {
      const fields = normalizePayload(item);
      await db.run(
        `INSERT INTO produits (
           company_id, name, sku, category, stock, price, status, description, image_url
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          Number(companyId),
          fields.name,
          fields.sku || null,
          fields.category || null,
          fields.stock,
          fields.price || null,
          fields.status,
          fields.description || null,
          fields.image || null,
        ],
      );
    }
  });
  return listProduits(companyId);
}
