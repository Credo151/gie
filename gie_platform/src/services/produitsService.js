import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { SAMPLE_PRODUCTS } from "../mocks/productsSample";

const STORAGE_KEY = "gie_produits_mock";

function authHeaders() {
  return { "Content-Type": "application/json" };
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

export async function listCategories() {
  if (USE_MOCK_JSON) {
    const map = new Map();
    for (const p of readMock()) {
      if (!p.category) continue;
      map.set(p.category, (map.get(p.category) || 0) + 1);
    }
    return [...map.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, "fr"));
  }
  const res = await fetch(`${API_BASE_URL}/produits/categories`, {
    headers: authHeaders(),
    credentials: "include",
  });
  return handle(res, "Impossible de charger les catégories");
}
