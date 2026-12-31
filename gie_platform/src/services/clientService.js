import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { mergeAllClientsForInvoice } from "./unifiedClientRegistry";
import { operationalScopeHeaders } from "./subsidiaryContext";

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
  return operationalScopeHeaders();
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
 * @typedef {Object} ClientsImportBilan
 * @property {Client[]} created
 * @property {{ ligne: number, nom: string, raison: string }[]} duplicates
 * @property {{ ligne: number, nom: string, raison: string }[]} invalid
 */

const phoneKey = (tel) => {
  const digits = String(tel || "").replace(/\D/g, "");
  return digits.length >= 8 ? digits.slice(-8) : "";
};

/**
 * Import en lot : les doublons (même e-mail ou même téléphone qu'un client
 * existant ou qu'une ligne précédente) sont écartés par le serveur.
 * @param {Partial<Client>[]} clients
 * @returns {Promise<ClientsImportBilan>}
 */
export async function createClientsBatch(clients) {
  if (USE_MOCK_JSON) {
    const { appendCreatedClientsBatch, computeNextClientId } = await import(
      "./unifiedClientRegistry"
    );
    const existing = await mergeAllClientsForInvoice();
    const emails = new Set(existing.map((c) => String(c.email || "").toLowerCase()).filter(Boolean));
    const phones = new Set(existing.map((c) => phoneKey(c.telephone)).filter(Boolean));
    let nextId = await computeNextClientId();
    const created = [];
    const duplicates = [];
    (clients || []).forEach((c, index) => {
      const e = String(c.email || "").trim().toLowerCase();
      const p = phoneKey(c.telephone);
      if ((e && emails.has(e)) || (p && phones.has(p))) {
        duplicates.push({ ligne: index + 1, nom: c.nom || "", raison: "Client déjà présent" });
        return;
      }
      if (e) emails.add(e);
      if (p) phones.add(p);
      created.push(normalizeClient({ ...c, id: nextId }));
      nextId += 1;
    });
    if (created.length) appendCreatedClientsBatch(created);
    return { created, duplicates, invalid: [] };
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
  const data = await res.json();
  return {
    created: Array.isArray(data?.created) ? data.created.map(normalizeClient) : [],
    duplicates: Array.isArray(data?.duplicates) ? data.duplicates : [],
    invalid: Array.isArray(data?.invalid) ? data.invalid : [],
  };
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
