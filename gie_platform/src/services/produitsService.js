import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { SAMPLE_PRODUCTS } from "../mocks/productsSample";
import { operationalScopeHeaders } from "./subsidiaryContext";

const STORAGE_KEY = "gie_produits_mock";

function authHeaders() {
  return operationalScopeHeaders({ "Content-Type": "application/json" });
}

function readMock() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return SAMPLE_PRODUCTS.map((p) => ({ ...p }));
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : SAMPLE_PRODUCTS.map((p) => ({ ...p }));
  } catch {
    return SAMPLE_PRODUCTS.map((p) => ({ ...p }));
  }
}

function writeMock(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

async function handle(res, fallback) {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || fallback);
  }
  return res.json();
}

/** @returns {Promise<object[]>} */
export async function listProduits(filters = {}) {
  if (USE_MOCK_JSON) {
    let list = readMock();
    const q = String(filters.q || "").trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.name?.toLowerCase().includes(q) ||
          p.sku?.toLowerCase().includes(q) ||
          p.category?.toLowerCase().includes(q),
      );
    }
    if (filters.status) list = list.filter((p) => p.status === filters.status);
    if (filters.category) list = list.filter((p) => p.category === filters.category);
    return list;
  }

  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.status) params.set("status", filters.status);
  if (filters.category) params.set("category", filters.category);
  const qs = params.toString();
  const res = await fetch(`${API_BASE_URL}/produits${qs ? `?${qs}` : ""}`, {
    headers: authHeaders(),
    credentials: "include",
  });
  return handle(res, "Impossible de charger les produits");
}

export async function getProduitById(id) {
  if (USE_MOCK_JSON) {
    return readMock().find((p) => String(p.id) === String(id)) || null;
  }
  const res = await fetch(`${API_BASE_URL}/produits/${id}`, {
    headers: authHeaders(),
    credentials: "include",
  });
  if (res.status === 404) return null;
  return handle(res, "Produit introuvable");
}

export async function createProduit(payload) {
  if (USE_MOCK_JSON) {
    const list = readMock();
    const nextId = list.reduce((max, p) => Math.max(max, Number(p.id) || 0), 0) + 1;
    const created = {
      id: nextId,
      image: payload.image || "",
      name: payload.name || "",
      sku: payload.sku || "",
      category: payload.category || "",
      stock: Number(payload.stock) || 0,
      price: payload.price || "",
      status: payload.status || "Actif",
      description: payload.description || "",
    };
    writeMock([...list, created]);
    return created;
  }
  const res = await fetch(`${API_BASE_URL}/produits`, {
    method: "POST",
    headers: authHeaders(),
    credentials: "include",
    body: JSON.stringify(payload),
  });
  return handle(res, "Création impossible");
}

export async function updateProduit(id, payload) {
  if (USE_MOCK_JSON) {
    const list = readMock();
    const idx = list.findIndex((p) => String(p.id) === String(id));
    if (idx < 0) throw new Error("Produit introuvable");
    const updated = { ...list[idx], ...payload, id: list[idx].id };
    list[idx] = updated;
    writeMock(list);
    return updated;
  }
  const res = await fetch(`${API_BASE_URL}/produits/${id}`, {
    method: "PATCH",
    headers: authHeaders(),
    credentials: "include",
    body: JSON.stringify(payload),
  });
  return handle(res, "Mise à jour impossible");
}

export async function deleteProduit(id) {
  if (USE_MOCK_JSON) {
    writeMock(readMock().filter((p) => String(p.id) !== String(id)));
    return { id: Number(id), deleted: true };
  }
  const res = await fetch(`${API_BASE_URL}/produits/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
    credentials: "include",
  });
  return handle(res, "Suppression impossible");
}

export async function importProduits(rows) {
  const items = (rows || []).map((r, idx) => ({
    name: r.name || r.Nom || r.product || r.Product || `Import ${idx + 1}`,
    sku: r.sku || r.SKU || "",
    category: r.category || r.Catégorie || "",
    stock: Number(r.stock || r.Stock || 0),
    price: r.price || r.Prix || "",
    status: r.status || r.Statut || "Actif",
    description: r.description || "",
    image: "",
  }));

  if (USE_MOCK_JSON) {
    const created = [];
    for (const item of items) {
      created.push(await createProduit(item));
    }
    return created;
  }

  const res = await fetch(`${API_BASE_URL}/produits/batch`, {
    method: "POST",
    headers: authHeaders(),
    credentials: "include",
    body: JSON.stringify({ produits: items }),
  });
  return handle(res, "Import impossible");
}

const CATEGORIES_MOCK_KEY = "gie_product_categories_mock";

function readCategoriesMock() {
  try {
    const raw = localStorage.getItem(CATEGORIES_MOCK_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeCategoriesMock(list) {
  localStorage.setItem(CATEGORIES_MOCK_KEY, JSON.stringify(list));
}

function withCategoryCounts(list) {
  const products = readMock();
  return list.map((category) => {
    const parent = list.find((item) => item.id === category.parentId);
    return {
      ...category,
      parent: parent?.nom || "—",
      nbProduits: products.filter(
        (product) =>
          product.category &&
          product.category.toLowerCase() === String(category.nom || "").toLowerCase(),
      ).length,
      ordre: String(category.id).padStart(3, "0"),
    };
  });
}

export async function listCategories() {
  if (USE_MOCK_JSON) return withCategoryCounts(readCategoriesMock());
  const res = await fetch(`${API_BASE_URL}/produits/categories`, {
    headers: authHeaders(),
    credentials: "include",
  });
  return handle(res, "Impossible de charger les catégories");
}

export async function getCategory(id) {
  if (USE_MOCK_JSON) {
    return (
      withCategoryCounts(readCategoriesMock()).find((item) => String(item.id) === String(id)) ||
      null
    );
  }
  const res = await fetch(`${API_BASE_URL}/produits/categories/${id}`, {
    headers: authHeaders(),
    credentials: "include",
  });
  if (res.status === 404) return null;
  return handle(res, "Catégorie introuvable");
}

export async function createCategory(payload) {
  if (USE_MOCK_JSON) {
    const list = readCategoriesMock();
    const nom = String(payload.nom || "").trim();
    if (!nom) throw new Error("Le nom de la catégorie est requis");
    if (list.some((item) => item.nom.toLowerCase() === nom.toLowerCase())) {
      throw new Error("Une catégorie porte déjà ce nom");
    }
    const created = {
      id: list.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1,
      nom,
      description: payload.description || "",
      parentId: payload.parentId || null,
      statut: payload.statut || "Actif",
    };
    writeCategoriesMock([...list, created]);
    return getCategory(created.id);
  }
  const res = await fetch(`${API_BASE_URL}/produits/categories`, {
    method: "POST",
    headers: authHeaders(),
    credentials: "include",
    body: JSON.stringify(payload),
  });
  return handle(res, "Création de la catégorie impossible");
}

export async function updateCategory(id, payload) {
  if (USE_MOCK_JSON) {
    const list = readCategoriesMock();
    const idx = list.findIndex((item) => String(item.id) === String(id));
    if (idx < 0) throw new Error("Catégorie introuvable");
    list[idx] = { ...list[idx], ...payload, id: list[idx].id };
    writeCategoriesMock(list);
    return getCategory(id);
  }
  const res = await fetch(`${API_BASE_URL}/produits/categories/${id}`, {
    method: "PATCH",
    headers: authHeaders(),
    credentials: "include",
    body: JSON.stringify(payload),
  });
  return handle(res, "Mise à jour de la catégorie impossible");
}

export async function deleteCategory(id) {
  if (USE_MOCK_JSON) {
    writeCategoriesMock(readCategoriesMock().filter((item) => String(item.id) !== String(id)));
    return { id: Number(id), deleted: true };
  }
  const res = await fetch(`${API_BASE_URL}/produits/categories/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
    credentials: "include",
  });
  return handle(res, "Suppression de la catégorie impossible");
}

const WAREHOUSES_MOCK_KEY = "gie_product_warehouses_mock";

function readWarehousesMock() {
  try {
    const raw = localStorage.getItem(WAREHOUSES_MOCK_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeWarehousesMock(list) {
  localStorage.setItem(WAREHOUSES_MOCK_KEY, JSON.stringify(list));
}

export async function listWarehouses() {
  if (USE_MOCK_JSON) return readWarehousesMock();
  const res = await fetch(`${API_BASE_URL}/produits/entrepots`, {
    headers: authHeaders(),
    credentials: "include",
  });
  return handle(res, "Impossible de charger les entrepôts");
}

export async function createWarehouse(payload) {
  if (USE_MOCK_JSON) {
    const list = readWarehousesMock();
    const nom = String(payload.nom || "").trim();
    if (!nom) throw new Error("Le nom de l'entrepôt est requis");
    const created = {
      id: list.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1,
      nom,
      type: payload.type || "Physique",
      localisation: payload.localisation || "",
      capacite: payload.capacite || "",
      responsable: payload.responsable || "",
      statut: payload.statut || "Actif",
      nbReferences: 0,
      quantite: 0,
    };
    writeWarehousesMock([created, ...list]);
    return created;
  }
  const res = await fetch(`${API_BASE_URL}/produits/entrepots`, {
    method: "POST",
    headers: authHeaders(),
    credentials: "include",
    body: JSON.stringify(payload),
  });
  return handle(res, "Création de l'entrepôt impossible");
}

export async function updateWarehouse(id, payload) {
  if (USE_MOCK_JSON) {
    const list = readWarehousesMock();
    const idx = list.findIndex((item) => String(item.id) === String(id));
    if (idx < 0) throw new Error("Entrepôt introuvable");
    list[idx] = { ...list[idx], ...payload, id: list[idx].id };
    writeWarehousesMock(list);
    return list[idx];
  }
  const res = await fetch(`${API_BASE_URL}/produits/entrepots/${id}`, {
    method: "PATCH",
    headers: authHeaders(),
    credentials: "include",
    body: JSON.stringify(payload),
  });
  return handle(res, "Mise à jour de l'entrepôt impossible");
}

export async function deleteWarehouse(id) {
  if (USE_MOCK_JSON) {
    writeWarehousesMock(readWarehousesMock().filter((item) => String(item.id) !== String(id)));
    return { id: Number(id), deleted: true };
  }
  const res = await fetch(`${API_BASE_URL}/produits/entrepots/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
    credentials: "include",
  });
  return handle(res, "Suppression de l'entrepôt impossible");
}

export async function listWarehouseStock(id) {
  if (USE_MOCK_JSON) return [];
  const res = await fetch(`${API_BASE_URL}/produits/entrepots/${id}/stock`, {
    headers: authHeaders(),
    credentials: "include",
  });
  return handle(res, "Impossible de charger le stock");
}

export async function setWarehouseStock(id, payload) {
  if (USE_MOCK_JSON) return [];
  const res = await fetch(`${API_BASE_URL}/produits/entrepots/${id}/stock`, {
    method: "PUT",
    headers: authHeaders(),
    credentials: "include",
    body: JSON.stringify(payload),
  });
  return handle(res, "Mise à jour du stock impossible");
}

export async function assignLooseStock(id, productId) {
  if (USE_MOCK_JSON) return [];
  const res = await fetch(`${API_BASE_URL}/produits/entrepots/${id}/stock/rattacher`, {
    method: "POST",
    headers: authHeaders(),
    credentials: "include",
    body: JSON.stringify({ productId }),
  });
  return handle(res, "Rattachement du stock impossible");
}

const MOVEMENTS_MOCK_KEY = "gie_stock_movements_mock";

function readMovementsMock() {
  try {
    const raw = localStorage.getItem(MOVEMENTS_MOCK_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeMovementsMock(list) {
  localStorage.setItem(MOVEMENTS_MOCK_KEY, JSON.stringify(list));
}

export async function listMovements() {
  if (USE_MOCK_JSON) return readMovementsMock();
  const res = await fetch(`${API_BASE_URL}/produits/mouvements`, {
    headers: authHeaders(),
    credentials: "include",
  });
  return handle(res, "Impossible de charger les mouvements");
}

export async function createMovement(payload) {
  if (USE_MOCK_JSON) {
    const list = readMovementsMock();
    const created = {
      id: list.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1,
      at: payload.at,
      ref: `MOV-MOCK-${String(list.length + 1).padStart(4, "0")}`,
      product: payload.product || "Produit",
      productId: payload.productId,
      movementType: payload.movementType,
      fromLoc: payload.fromLoc || "—",
      toLoc: payload.toLoc || "—",
      fromWarehouseId: payload.fromWarehouseId || null,
      toWarehouseId: payload.toWarehouseId,
      quantity: payload.quantity,
      status: "Actif",
    };
    writeMovementsMock([created, ...list]);
    return created;
  }
  const res = await fetch(`${API_BASE_URL}/produits/mouvements`, {
    method: "POST",
    headers: authHeaders(),
    credentials: "include",
    body: JSON.stringify(payload),
  });
  return handle(res, "Enregistrement du mouvement impossible");
}

export async function updateMovement(id, payload) {
  if (USE_MOCK_JSON) {
    const list = readMovementsMock();
    const idx = list.findIndex((item) => String(item.id) === String(id));
    if (idx < 0) throw new Error("Mouvement introuvable");
    list[idx] = { ...list[idx], ...payload, id: list[idx].id, ref: list[idx].ref };
    writeMovementsMock(list);
    return list[idx];
  }
  const res = await fetch(`${API_BASE_URL}/produits/mouvements/${id}`, {
    method: "PATCH",
    headers: authHeaders(),
    credentials: "include",
    body: JSON.stringify(payload),
  });
  return handle(res, "Mise à jour du mouvement impossible");
}

export async function deleteMovement(id) {
  if (USE_MOCK_JSON) {
    writeMovementsMock(readMovementsMock().filter((item) => String(item.id) !== String(id)));
    return { id: Number(id), deleted: true };
  }
  const res = await fetch(`${API_BASE_URL}/produits/mouvements/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
    credentials: "include",
  });
  return handle(res, "Suppression du mouvement impossible");
}
