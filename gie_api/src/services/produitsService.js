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
    `DELETE FROM product_stock WHERE product_id = ? AND company_id = ?`,
    [Number(id), Number(companyId)],
  );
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

const CATEGORY_STATUTS = new Set(["Actif", "Inactif"]);

function mapCategoryRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    nom: row.name || "",
    description: row.description || "",
    parentId: row.parent_id || null,
    parent: row.parent_name || "—",
    statut: row.status || "Actif",
    nbProduits: Number(row.product_count) || 0,
    ordre: String(row.id).padStart(3, "0"),
  };
}

const CATEGORY_SELECT = `
  SELECT c.*,
         parent.name AS parent_name,
         (
           SELECT COUNT(*) FROM produits pr
           WHERE pr.company_id = c.company_id
             AND pr.deleted_at IS NULL
             AND lower(pr.category) = lower(c.name)
         ) AS product_count
  FROM product_categories c
  LEFT JOIN product_categories parent
    ON parent.id = c.parent_id
   AND parent.company_id = c.company_id
   AND parent.deleted_at IS NULL
`;

export async function listCategories(companyId) {
  const rows = await many(
    `${CATEGORY_SELECT}
     WHERE c.company_id = ? AND c.deleted_at IS NULL
     ORDER BY lower(c.name) ASC, c.id ASC`,
    [Number(companyId)],
  );
  return rows.map((row, index) => ({
    ...mapCategoryRow(row),
    ordre: String(index + 1).padStart(3, "0"),
  }));
}

export async function getCategoryById(id, companyId) {
  const row = await one(
    `${CATEGORY_SELECT}
     WHERE c.id = ? AND c.company_id = ? AND c.deleted_at IS NULL`,
    [Number(id), Number(companyId)],
  );
  return mapCategoryRow(row);
}

async function findCategoryByName(companyId, name, exceptId = 0) {
  return one(
    `SELECT id, name, parent_id FROM product_categories
     WHERE company_id = ? AND deleted_at IS NULL
       AND lower(name) = lower(?) AND id <> ?`,
    [Number(companyId), String(name).trim(), Number(exceptId) || 0],
  );
}

async function assertParentAllowed(companyId, categoryId, parentId) {
  if (parentId == null || parentId === "") return null;
  const parent = Number(parentId);
  if (!Number.isFinite(parent)) throw httpError(400, "Catégorie parente invalide");
  if (categoryId && parent === Number(categoryId)) {
    throw httpError(400, "Une catégorie ne peut pas être son propre parent");
  }
  let cursorId = parent;
  const seen = new Set();
  while (cursorId) {
    if (seen.has(cursorId)) break;
    seen.add(cursorId);
    if (categoryId && cursorId === Number(categoryId)) {
      throw httpError(400, "Ce parent créerait une boucle entre catégories");
    }
    const row = await one(
      `SELECT id, parent_id FROM product_categories
       WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
      [cursorId, Number(companyId)],
    );
    if (!row) throw httpError(400, "Catégorie parente introuvable");
    cursorId = row.parent_id || null;
  }
  return parent;
}

function categoryFields(payload = {}, existing = {}) {
  const name = String(payload.nom ?? payload.name ?? existing.nom ?? "").trim();
  if (!name) throw httpError(400, "Le nom de la catégorie est requis");
  const statusRaw = String(payload.statut ?? payload.status ?? existing.statut ?? "Actif").trim();
  return {
    name,
    description: String(payload.description ?? existing.description ?? "").trim(),
    status: CATEGORY_STATUTS.has(statusRaw) ? statusRaw : "Actif",
    parentId:
      payload.parentId !== undefined
        ? payload.parentId
        : payload.parent_id !== undefined
          ? payload.parent_id
          : existing.parentId ?? null,
  };
}

async function renameProductsCategory(companyId, previousName, nextName) {
  if (!previousName || previousName.toLowerCase() === nextName.toLowerCase()) return;
  await run(
    `UPDATE produits
     SET category = ?, updated_at = CURRENT_TIMESTAMP
     WHERE company_id = ? AND deleted_at IS NULL AND lower(category) = lower(?)`,
    [nextName, Number(companyId), previousName],
  );
}

export async function createCategory(companyId, payload = {}) {
  const fields = categoryFields(payload);
  const duplicate = await findCategoryByName(companyId, fields.name);
  if (duplicate) throw httpError(409, "Une catégorie porte déjà ce nom");
  let parentId = fields.parentId;
  if ((parentId == null || parentId === "") && payload.parentName) {
    const parentName = String(payload.parentName).trim();
    if (parentName && parentName !== "—") {
      const parent = await findCategoryByName(companyId, parentName);
      parentId = parent?.id ?? null;
    }
  }
  parentId = await assertParentAllowed(companyId, null, parentId);
  const result = await run(
    `INSERT INTO product_categories (company_id, name, description, parent_id, status)
     VALUES (?, ?, ?, ?, ?)`,
    [
      Number(companyId),
      fields.name,
      fields.description || null,
      parentId,
      fields.status,
    ],
  );
  return getCategoryById(result.id, companyId);
}

export async function updateCategory(id, companyId, payload = {}) {
  const existing = await getCategoryById(id, companyId);
  if (!existing) throw httpError(404, "Catégorie introuvable");
  const fields = categoryFields(payload, existing);
  const duplicate = await findCategoryByName(companyId, fields.name, existing.id);
  if (duplicate) throw httpError(409, "Une catégorie porte déjà ce nom");
  const parentId = await assertParentAllowed(companyId, existing.id, fields.parentId);
  await run(
    `UPDATE product_categories SET
       name = ?, description = ?, parent_id = ?, status = ?,
       updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [
      fields.name,
      fields.description || null,
      parentId,
      fields.status,
      Number(existing.id),
      Number(companyId),
    ],
  );
  await renameProductsCategory(companyId, existing.nom, fields.name);
  return getCategoryById(existing.id, companyId);
}

export async function deleteCategory(id, companyId) {
  const existing = await getCategoryById(id, companyId);
  if (!existing) throw httpError(404, "Catégorie introuvable");
  const child = await one(
    `SELECT id FROM product_categories
     WHERE parent_id = ? AND company_id = ? AND deleted_at IS NULL`,
    [Number(existing.id), Number(companyId)],
  );
  if (child) {
    throw httpError(400, "Retirez d'abord les sous-catégories");
  }
  await run(
    `UPDATE produits
     SET category = NULL, updated_at = CURRENT_TIMESTAMP
     WHERE company_id = ? AND deleted_at IS NULL AND lower(category) = lower(?)`,
    [Number(companyId), existing.nom],
  );
  await run(
    `UPDATE product_categories
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [Number(existing.id), Number(companyId)],
  );
  return { id: Number(existing.id), deleted: true };
}

const WAREHOUSE_TYPES = new Set(["Physique", "Virtuel"]);
const WAREHOUSE_STATUTS = new Set(["Actif", "Désactivé"]);

function mapWarehouseRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    nom: row.name || "",
    type: row.kind || "Physique",
    localisation: row.location || "",
    capacite: row.capacity || "",
    responsable: row.manager || "",
    statut: row.status || "Actif",
    nbReferences: Number(row.reference_count) || 0,
    quantite: Number(row.quantity_total) || 0,
  };
}

const WAREHOUSE_SELECT = `
  SELECT w.*,
         (
           SELECT COUNT(*) FROM product_stock s
           WHERE s.warehouse_id = w.id AND s.quantity > 0
         ) AS reference_count,
         (
           SELECT COALESCE(SUM(s.quantity), 0) FROM product_stock s
           WHERE s.warehouse_id = w.id
         ) AS quantity_total
  FROM product_warehouses w
`;

function warehouseFields(payload = {}, existing = {}) {
  const name = String(payload.nom ?? payload.name ?? existing.nom ?? "").trim();
  if (!name) throw httpError(400, "Le nom de l'entrepôt est requis");
  const typeRaw = String(payload.type ?? payload.kind ?? existing.type ?? "Physique").trim();
  const statusRaw = String(payload.statut ?? payload.status ?? existing.statut ?? "Actif").trim();
  return {
    name,
    kind: WAREHOUSE_TYPES.has(typeRaw) ? typeRaw : "Physique",
    location: String(payload.localisation ?? payload.location ?? existing.localisation ?? "").trim(),
    capacity: String(payload.capacite ?? payload.capacity ?? existing.capacite ?? "").trim(),
    manager: String(payload.responsable ?? payload.manager ?? existing.responsable ?? "").trim(),
    status: WAREHOUSE_STATUTS.has(statusRaw) ? statusRaw : "Actif",
  };
}

export async function listWarehouses(companyId) {
  const rows = await many(
    `${WAREHOUSE_SELECT}
     WHERE w.company_id = ? AND w.deleted_at IS NULL
     ORDER BY lower(w.name) ASC, w.id ASC`,
    [Number(companyId)],
  );
  return rows.map(mapWarehouseRow);
}

export async function getWarehouseById(id, companyId) {
  const row = await one(
    `${WAREHOUSE_SELECT}
     WHERE w.id = ? AND w.company_id = ? AND w.deleted_at IS NULL`,
    [Number(id), Number(companyId)],
  );
  return mapWarehouseRow(row);
}

async function findWarehouseByName(companyId, name, exceptId = 0) {
  return one(
    `SELECT id FROM product_warehouses
     WHERE company_id = ? AND deleted_at IS NULL
       AND lower(name) = lower(?) AND id <> ?`,
    [Number(companyId), String(name).trim(), Number(exceptId) || 0],
  );
}

export async function createWarehouse(companyId, payload = {}) {
  const fields = warehouseFields(payload);
  if (await findWarehouseByName(companyId, fields.name)) {
    throw httpError(409, "Un entrepôt porte déjà ce nom");
  }
  const result = await run(
    `INSERT INTO product_warehouses (
       company_id, name, kind, location, capacity, manager, status
     ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      Number(companyId),
      fields.name,
      fields.kind,
      fields.location || null,
      fields.capacity || null,
      fields.manager || null,
      fields.status,
    ],
  );
  return getWarehouseById(result.id, companyId);
}

export async function updateWarehouse(id, companyId, payload = {}) {
  const existing = await getWarehouseById(id, companyId);
  if (!existing) throw httpError(404, "Entrepôt introuvable");
  const fields = warehouseFields(payload, existing);
  if (await findWarehouseByName(companyId, fields.name, existing.id)) {
    throw httpError(409, "Un entrepôt porte déjà ce nom");
  }
  await run(
    `UPDATE product_warehouses SET
       name = ?, kind = ?, location = ?, capacity = ?, manager = ?, status = ?,
       updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [
      fields.name,
      fields.kind,
      fields.location || null,
      fields.capacity || null,
      fields.manager || null,
      fields.status,
      Number(existing.id),
      Number(companyId),
    ],
  );
  return getWarehouseById(existing.id, companyId);
}

export async function deleteWarehouse(id, companyId) {
  const existing = await getWarehouseById(id, companyId);
  if (!existing) throw httpError(404, "Entrepôt introuvable");
  if (existing.quantite > 0) {
    throw httpError(400, "Retirez d'abord le stock de cet entrepôt");
  }
  await run(`DELETE FROM product_stock WHERE warehouse_id = ? AND company_id = ?`, [
    Number(existing.id),
    Number(companyId),
  ]);
  await run(
    `UPDATE product_warehouses
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [Number(existing.id), Number(companyId)],
  );
  return { id: Number(existing.id), deleted: true };
}

function mapStockRow(row) {
  const stock = Number(row.stock) || 0;
  const placed = Number(row.quantity_placed) || 0;
  return {
    id: row.id,
    nom: row.name || "",
    sku: row.sku || "",
    stock,
    quantite: Number(row.quantity_here) || 0,
    horsEntrepot: Math.max(0, stock - placed),
  };
}

const STOCK_SELECT = `
  SELECT p.id, p.name, p.sku, p.stock,
         COALESCE(here.quantity, 0) AS quantity_here,
         COALESCE((
           SELECT SUM(s.quantity) FROM product_stock s
           WHERE s.product_id = p.id AND s.company_id = p.company_id
         ), 0) AS quantity_placed
  FROM produits p
  LEFT JOIN product_stock here
    ON here.product_id = p.id AND here.warehouse_id = ?
  WHERE p.company_id = ? AND p.deleted_at IS NULL
  ORDER BY lower(p.name) ASC, p.id ASC
`;

export async function listWarehouseStock(companyId, warehouseId) {
  const warehouse = await getWarehouseById(warehouseId, companyId);
  if (!warehouse) throw httpError(404, "Entrepôt introuvable");
  const rows = await many(STOCK_SELECT, [Number(warehouse.id), Number(companyId)]);
  return rows.map(mapStockRow);
}

async function assertWarehouseActive(companyId, warehouseId) {
  const warehouse = await getWarehouseById(warehouseId, companyId);
  if (!warehouse) throw httpError(404, "Entrepôt introuvable");
  if (warehouse.statut === "Désactivé") {
    throw httpError(400, "Cet entrepôt est désactivé");
  }
  return warehouse;
}

export async function setWarehouseStock(companyId, warehouseId, payload = {}) {
  const warehouse = await assertWarehouseActive(companyId, warehouseId);
  const productId = Number(payload.productId ?? payload.produitId);
  const quantity = Math.floor(Number(payload.quantity ?? payload.quantite));
  if (!Number.isFinite(productId) || !Number.isFinite(quantity) || quantity < 0) {
    throw httpError(400, "Quantité invalide");
  }
  const product = await getProduitById(productId, companyId);
  if (!product) throw httpError(404, "Produit introuvable");

  await tx(async (db) => {
    const placedRow = await db.one(
      `SELECT COALESCE(SUM(quantity), 0) AS total
       FROM product_stock WHERE product_id = ? AND company_id = ?`,
      [productId, Number(companyId)],
    );
    const hereRow = await db.one(
      `SELECT quantity FROM product_stock WHERE warehouse_id = ? AND product_id = ?`,
      [Number(warehouse.id), productId],
    );
    const placed = Number(placedRow?.total) || 0;
    const here = Number(hereRow?.quantity) || 0;
    const unassigned = Math.max(0, product.stock - placed);
    const delta = quantity - here;
    const created = delta > 0 ? Math.max(0, delta - unassigned) : delta;
    const nextStock = product.stock + created;
    if (nextStock < 0) throw httpError(400, "Quantité invalide");
    if (quantity === 0) {
      await db.run(
        `DELETE FROM product_stock WHERE warehouse_id = ? AND product_id = ?`,
        [Number(warehouse.id), productId],
      );
    } else {
      await db.run(
        `INSERT INTO product_stock (company_id, warehouse_id, product_id, quantity)
         VALUES (?, ?, ?, ?)
         ON CONFLICT (warehouse_id, product_id)
         DO UPDATE SET quantity = excluded.quantity, updated_at = CURRENT_TIMESTAMP`,
        [Number(companyId), Number(warehouse.id), productId, quantity],
      );
    }
    await db.run(
      `UPDATE produits SET stock = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND company_id = ?`,
      [nextStock, productId, Number(companyId)],
    );
  });
  return listWarehouseStock(companyId, warehouse.id);
}

export async function assignLooseStock(companyId, warehouseId, productId) {
  const warehouse = await assertWarehouseActive(companyId, warehouseId);
  const product = await getProduitById(productId, companyId);
  if (!product) throw httpError(404, "Produit introuvable");

  await tx(async (db) => {
    const placedRow = await db.one(
      `SELECT COALESCE(SUM(quantity), 0) AS total
       FROM product_stock WHERE product_id = ? AND company_id = ?`,
      [Number(product.id), Number(companyId)],
    );
    const hereRow = await db.one(
      `SELECT quantity FROM product_stock WHERE warehouse_id = ? AND product_id = ?`,
      [Number(warehouse.id), Number(product.id)],
    );
    const unassigned = Math.max(0, product.stock - (Number(placedRow?.total) || 0));
    if (unassigned <= 0) {
      throw httpError(400, "Ce produit n'a pas de stock hors entrepôt");
    }
    const next = (Number(hereRow?.quantity) || 0) + unassigned;
    await db.run(
      `INSERT INTO product_stock (company_id, warehouse_id, product_id, quantity)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (warehouse_id, product_id)
       DO UPDATE SET quantity = excluded.quantity, updated_at = CURRENT_TIMESTAMP`,
      [Number(companyId), Number(warehouse.id), Number(product.id), next],
    );
  });
  return listWarehouseStock(companyId, warehouse.id);
}

function canonicalMovementType(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (raw === "transfert") return "Transfert";
  if (raw === "acquisition") return "Acquisition";
  throw httpError(400, "Type de mouvement invalide");
}

function normalizeMovedAt(value) {
  const raw = String(value || "").trim();
  if (!raw) {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:00`;
  }
  const match = raw.replace(" ", "T").match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2})?/);
  if (!match) throw httpError(400, "Date invalide");
  return `${match[1]}T${match[2]}:00`;
}

function asMovedAt(value) {
  const match = String(value || "").trim().replace(" ", "T").match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::(\d{2}))?/);
  if (!match) return String(value || "");
  return `${match[1]}T${match[2]}:${match[3] || "00"}`;
}

function movementInput(payload = {}) {
  const movementType = canonicalMovementType(payload.movementType ?? payload.type);
  const productId = Number(payload.productId ?? payload.produitId);
  if (!Number.isInteger(productId) || productId <= 0) throw httpError(400, "Produit requis");
  const quantity = Number(payload.quantity ?? payload.quantite);
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw httpError(400, "La quantité doit être un entier d'au moins 1");
  }
  const toWarehouseId = Number(payload.toWarehouseId ?? payload.versId);
  if (!Number.isInteger(toWarehouseId) || toWarehouseId <= 0) {
    throw httpError(400, "Entrepôt d'arrivée requis");
  }
  let fromWarehouseId = null;
  if (movementType === "Transfert") {
    fromWarehouseId = Number(payload.fromWarehouseId ?? payload.deId);
    if (!Number.isInteger(fromWarehouseId) || fromWarehouseId <= 0) {
      throw httpError(400, "Entrepôt d'origine requis");
    }
    if (fromWarehouseId === toWarehouseId) {
      throw httpError(400, "L'origine et l'arrivée doivent être différentes");
    }
  }
  return {
    movementType,
    productId,
    quantity,
    fromWarehouseId,
    toWarehouseId,
    movedAt: normalizeMovedAt(payload.at ?? payload.movedAt ?? payload.date),
  };
}

function mapMovementRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    at: asMovedAt(row.moved_at),
    ref: row.reference,
    product: row.product_name || "Produit supprimé",
    productId: row.product_id,
    movementType: row.movement_type,
    fromLoc: row.from_name || "—",
    toLoc: row.to_name || "—",
    fromWarehouseId: row.from_warehouse_id,
    toWarehouseId: row.to_warehouse_id,
    quantity: Number(row.quantity) || 0,
    status: row.status || "Actif",
  };
}

const MOVEMENT_SELECT = `
  SELECT m.*,
         CASE WHEN p.deleted_at IS NULL THEN p.name ELSE NULL END AS product_name,
         fw.name AS from_name,
         tw.name AS to_name
  FROM stock_movements m
  LEFT JOIN produits p ON p.id = m.product_id AND p.company_id = m.company_id
  LEFT JOIN product_warehouses fw ON fw.id = m.from_warehouse_id AND fw.company_id = m.company_id
  LEFT JOIN product_warehouses tw ON tw.id = m.to_warehouse_id AND tw.company_id = m.company_id
`;

async function getMovementById(id, companyId, db = { one }) {
  const row = await db.one(
    `${MOVEMENT_SELECT}
     WHERE m.id = ? AND m.company_id = ? AND m.deleted_at IS NULL`,
    [Number(id), Number(companyId)],
  );
  return mapMovementRow(row);
}

export async function listMovements(companyId) {
  const rows = await many(
    `${MOVEMENT_SELECT}
     WHERE m.company_id = ? AND m.deleted_at IS NULL
     ORDER BY m.moved_at DESC, m.id DESC`,
    [Number(companyId)],
  );
  return rows.map(mapMovementRow);
}

async function adjustWarehouseStock(db, companyId, warehouseId, productId, delta) {
  const row = await db.one(
    `SELECT quantity FROM product_stock WHERE warehouse_id = ? AND product_id = ? AND company_id = ?`,
    [Number(warehouseId), Number(productId), Number(companyId)],
  );
  const next = (Number(row?.quantity) || 0) + delta;
  if (next < 0) return false;
  if (next === 0) {
    await db.run(
      `DELETE FROM product_stock WHERE warehouse_id = ? AND product_id = ? AND company_id = ?`,
      [Number(warehouseId), Number(productId), Number(companyId)],
    );
    return true;
  }
  await db.run(
    `INSERT INTO product_stock (company_id, warehouse_id, product_id, quantity)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (warehouse_id, product_id)
     DO UPDATE SET quantity = excluded.quantity, updated_at = CURRENT_TIMESTAMP`,
    [Number(companyId), Number(warehouseId), Number(productId), next],
  );
  return true;
}

async function requireActiveWarehouse(db, companyId, warehouseId, role) {
  const warehouse = await db.one(
    `SELECT id, status, deleted_at FROM product_warehouses
     WHERE id = ? AND company_id = ?`,
    [Number(warehouseId), Number(companyId)],
  );
  if (!warehouse || warehouse.deleted_at) {
    throw httpError(404, `Entrepôt ${role} introuvable`);
  }
  if (warehouse.status === "Désactivé") {
    throw httpError(400, `L'entrepôt ${role} est désactivé`);
  }
  return warehouse;
}

async function requireExistingWarehouse(db, companyId, warehouseId, role) {
  const warehouse = await db.one(
    `SELECT id, deleted_at FROM product_warehouses WHERE id = ? AND company_id = ?`,
    [Number(warehouseId), Number(companyId)],
  );
  if (!warehouse || warehouse.deleted_at) {
    throw httpError(400, `L'entrepôt ${role} n'existe plus`);
  }
}

async function applyMovement(db, companyId, input) {
  const product = await db.one(
    `SELECT id FROM produits WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [input.productId, Number(companyId)],
  );
  if (!product) throw httpError(404, "Produit introuvable");
  await requireActiveWarehouse(db, companyId, input.toWarehouseId, "d'arrivée");
  if (input.movementType === "Transfert") {
    await requireActiveWarehouse(db, companyId, input.fromWarehouseId, "d'origine");
    const taken = await adjustWarehouseStock(
      db, companyId, input.fromWarehouseId, input.productId, -input.quantity,
    );
    if (!taken) throw httpError(400, "Stock insuffisant dans l'entrepôt d'origine");
    await adjustWarehouseStock(db, companyId, input.toWarehouseId, input.productId, input.quantity);
    return;
  }
  await adjustWarehouseStock(db, companyId, input.toWarehouseId, input.productId, input.quantity);
  await db.run(
    `UPDATE produits SET stock = stock + ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [input.quantity, input.productId, Number(companyId)],
  );
}

async function reverseMovement(db, companyId, row, { allowMissingProduct }) {
  const product = await db.one(
    `SELECT id, stock, deleted_at FROM produits WHERE id = ? AND company_id = ?`,
    [Number(row.product_id), Number(companyId)],
  );
  if (!product || product.deleted_at) {
    if (allowMissingProduct) return;
    throw httpError(400, "Le produit de ce mouvement a été supprimé");
  }
  const quantity = Number(row.quantity) || 0;
  if (row.movement_type === "Transfert") {
    await requireExistingWarehouse(db, companyId, row.to_warehouse_id, "d'arrivée");
    await requireExistingWarehouse(db, companyId, row.from_warehouse_id, "d'origine");
    const removed = await adjustWarehouseStock(
      db, companyId, row.to_warehouse_id, row.product_id, -quantity,
    );
    if (!removed) {
      throw httpError(400, "Impossible d'annuler ce mouvement : le stock d'arrivée a déjà été utilisé");
    }
    await adjustWarehouseStock(db, companyId, row.from_warehouse_id, row.product_id, quantity);
    return;
  }
  await requireExistingWarehouse(db, companyId, row.to_warehouse_id, "d'arrivée");
  const removed = await adjustWarehouseStock(
    db, companyId, row.to_warehouse_id, row.product_id, -quantity,
  );
  if (!removed) {
    throw httpError(400, "Impossible d'annuler ce mouvement : le stock d'arrivée a déjà été utilisé");
  }
  if ((Number(product.stock) || 0) < quantity) {
    throw httpError(400, "Impossible d'annuler ce mouvement : le stock du produit a déjà été utilisé");
  }
  await db.run(
    `UPDATE produits SET stock = stock - ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [quantity, Number(row.product_id), Number(companyId)],
  );
}

async function nextMovementReference(db, companyId, movedAt) {
  const prefix = `MOV-${String(movedAt).slice(0, 4)}-`;
  const row = await db.one(
    `SELECT reference FROM stock_movements
     WHERE company_id = ? AND reference LIKE ?
     ORDER BY reference DESC
     LIMIT 1`,
    [Number(companyId), `${prefix}%`],
  );
  const seq = row ? Number(String(row.reference).slice(prefix.length)) : 0;
  const next = Number.isFinite(seq) ? seq + 1 : 1;
  return `${prefix}${String(next).padStart(4, "0")}`;
}

function sameMovementEffect(row, input) {
  return row.movement_type === input.movementType
    && Number(row.product_id) === input.productId
    && Number(row.quantity) === input.quantity
    && Number(row.to_warehouse_id) === input.toWarehouseId
    && Number(row.from_warehouse_id || 0) === Number(input.fromWarehouseId || 0);
}

export async function createMovement(companyId, payload = {}) {
  const input = movementInput(payload);
  const id = await tx(async (db) => {
    await applyMovement(db, companyId, input);
    const reference = await nextMovementReference(db, companyId, input.movedAt);
    const result = await db.run(
      `INSERT INTO stock_movements (
         company_id, reference, product_id, movement_type,
         from_warehouse_id, to_warehouse_id, quantity, status, moved_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Actif', ?)`,
      [
        Number(companyId),
        reference,
        input.productId,
        input.movementType,
        input.fromWarehouseId,
        input.toWarehouseId,
        input.quantity,
        input.movedAt,
      ],
    );
    return result.id;
  });
  return getMovementById(id, companyId);
}

export async function updateMovement(id, companyId, payload = {}) {
  const input = movementInput(payload);
  await tx(async (db) => {
    const row = await db.one(
      `SELECT * FROM stock_movements
       WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
      [Number(id), Number(companyId)],
    );
    if (!row) throw httpError(404, "Mouvement introuvable");
    if (!sameMovementEffect(row, input)) {
      await reverseMovement(db, companyId, row, { allowMissingProduct: false });
      await applyMovement(db, companyId, input);
    }
    await db.run(
      `UPDATE stock_movements SET
         product_id = ?, movement_type = ?, from_warehouse_id = ?, to_warehouse_id = ?,
         quantity = ?, moved_at = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
      [
        input.productId,
        input.movementType,
        input.fromWarehouseId,
        input.toWarehouseId,
        input.quantity,
        input.movedAt,
        Number(id),
        Number(companyId),
      ],
    );
  });
  return getMovementById(id, companyId);
}

export async function deleteMovement(id, companyId) {
  await tx(async (db) => {
    const row = await db.one(
      `SELECT * FROM stock_movements
       WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
      [Number(id), Number(companyId)],
    );
    if (!row) throw httpError(404, "Mouvement introuvable");
    await reverseMovement(db, companyId, row, { allowMissingProduct: true });
    await db.run(
      `UPDATE stock_movements
       SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND company_id = ?`,
      [Number(id), Number(companyId)],
    );
  });
  return { id: Number(id), deleted: true };
}

/** Remplace le catalogue produits d'une entreprise (seed). */
export async function replaceCompanyProduits(companyId, items) {
  await tx(async (db) => {
    await db.run(`DELETE FROM stock_movements WHERE company_id = ?`, [Number(companyId)]);
    await db.run(`DELETE FROM product_stock WHERE company_id = ?`, [Number(companyId)]);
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
