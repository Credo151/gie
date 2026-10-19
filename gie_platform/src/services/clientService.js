import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { mergeAllClientsForInvoice } from "./unifiedClientRegistry";
import { subsidiaryAwareHeaders } from "./subsidiaryContext";

/**
 * @typedef {Object} Client
 * @property {number|string} id
 * @property {string} nom
 * @property {string} [adresse]
 * @property {string} [telephone]
 * @property {string} [email]
 * @property {string} [entrepotId] — identifiant d'entrepôt (clé métier)
 */

/**
 * @typedef {Object} EntrepotOption
 * @property {string} id
 * @property {string} label
 */

function authHeaders() {
  return subsidiaryAwareHeaders();
}

/**
 * Normalise un enregistrement client (API ou JSON) vers un objet cohérent.
 * @param {Object} raw
 * @returns {Client}
 */
export function normalizeClient(raw) {
  if (!raw || typeof raw !== "object") {
    return { id: "", nom: "", adresse: "", telephone: "", email: "", entrepotId: "" };
  }
  const base = {
    id: raw.id ?? "",
    nom: String(raw.nom ?? "").trim(),
    adresse: String(raw.adresse ?? raw.address ?? "").trim(),
    telephone: String(raw.telephone ?? raw.phone ?? raw.tel ?? "").trim(),
    email: String(raw.email ?? raw.mail ?? "").trim(),
    entrepotId: String(raw.entrepotId ?? raw.entrepot_id ?? raw.warehouseId ?? "").trim(),
  };
  const av = String(raw.avatarUrl ?? raw.avatar ?? "").trim();
  if (av) base.avatarUrl = av;
  if (raw.crmExtended && typeof raw.crmExtended === "object") {
    base.crmExtended = raw.crmExtended;
  }
  return base;
}

/**
 * Liste des clients (recherche / autocomplete).
 * @returns {Promise<Client[]>}
 */
export async function getClients() {
  if (USE_MOCK_JSON) {
    return mergeAllClientsForInvoice();
  }

  const res = await fetch(`${API_BASE_URL}/clients`, {
    headers: { ...authHeaders(), "Content-Type": "application/json" },
  });
  if (!res.ok) throw new Error("Erreur API clients");
  const list = await res.json();
  return Array.isArray(list) ? list.map(normalizeClient) : [];
}

/**
 * Détail d'un client.
 * @param {number|string} id
 * @returns {Promise<Client>}
 */
export async function getClientById(id) {
  if (id === "" || id == null) {
    throw new Error("Identifiant client manquant");
  }

  if (USE_MOCK_JSON) {
    const list = await mergeAllClientsForInvoice();
    const found = list.find((c) => String(c.id) === String(id));
    if (!found) throw new Error("Client introuvable");
    return normalizeClient(found);
  }

  const res = await fetch(`${API_BASE_URL}/clients/${encodeURIComponent(id)}`, {
    headers: { ...authHeaders(), "Content-Type": "application/json" },
  });
  if (!res.ok) throw new Error("Erreur API client");
  const raw = await res.json();
  return normalizeClient(raw);
}

/**
 * @param {Partial<Client>} payload
 * @returns {Promise<Client>}
 */
export async function createClient(payload) {
  if (USE_MOCK_JSON) {
    const { appendCreatedClient, computeNextClientId } = await import(
      "./unifiedClientRegistry"
    );
    const nextId = await computeNextClientId();
    const client = normalizeClient({ ...payload, id: nextId });
    appendCreatedClient(client);
    return client;
  }

  const res = await fetch(`${API_BASE_URL}/clients`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Erreur création client");
  }
  return normalizeClient(await res.json());
}

/**
 * @param {number|string} id
 * @param {Partial<Client>} payload
 * @returns {Promise<Client>}
 */
export async function updateClient(id, payload) {
  if (USE_MOCK_JSON) {
    const { upsertCreatedClient } = await import("./unifiedClientRegistry");
    const client = normalizeClient({ ...payload, id });
    upsertCreatedClient(client);
    return client;
  }

  const res = await fetch(`${API_BASE_URL}/clients/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Erreur mise à jour client");
  }
  const client = normalizeClient(await res.json());
  const { CLIENTS_UPDATED_EVENT } = await import("./unifiedClientRegistry");
  window.dispatchEvent(new Event(CLIENTS_UPDATED_EVENT));
  return client;
}

/**
 * @param {number|string} id
 */
export async function deleteClient(id) {
  if (USE_MOCK_JSON) {
    const { deleteClientFromUnifiedList } = await import("./unifiedClientRegistry");
    deleteClientFromUnifiedList(id);
    return { id, deleted: true };
  }

  const res = await fetch(`${API_BASE_URL}/clients/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Erreur suppression client");
  }
  return res.json();
}

/**
 * @param {Partial<Client>[]} clients
 * @returns {Promise<Client[]>}
 */
export async function createClientsBatch(clients) {
  if (USE_MOCK_JSON) {
    const { appendCreatedClientsBatch, computeNextClientId } = await import(
      "./unifiedClientRegistry"
    );
    let nextId = await computeNextClientId();
    const batch = (clients || []).map((c) => {
      const n = normalizeClient({ ...c, id: nextId });
      nextId += 1;
      return n;
    });
    appendCreatedClientsBatch(batch);
    return batch;
  }

  const res = await fetch(`${API_BASE_URL}/clients/batch`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({ clients }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Erreur import clients");
  }
  const list = await res.json();
  return Array.isArray(list) ? list.map(normalizeClient) : [];
}

/**
 * Liste des entrepôts pour le sélecteur (référentiel).
 * @returns {Promise<EntrepotOption[]>}
 */
export async function getEntrepots() {
  if (USE_MOCK_JSON) {
    const res = await fetch("/data/entrepots.json");
    if (!res.ok) throw new Error("Impossible de charger les entrepôts");
    const list = await res.json();
    return Array.isArray(list) ? list : [];
  }

  const res = await fetch(`${API_BASE_URL}/entrepots`, {
    headers: { ...authHeaders(), "Content-Type": "application/json" },
  });
  if (!res.ok) throw new Error("Erreur API entrepôts");
  const list = await res.json();
  return Array.isArray(list) ? list : [];
}
