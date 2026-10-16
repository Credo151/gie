import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import {
  mergeAllClientsForInvoice,
  loadCreatedClientsFromStorage,
} from "./unifiedClientRegistry";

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
  return {};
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
 * Le backend peut renvoyer des champs complets ou seulement id + nom ;
 * hydratez avec {@link getClientById} si besoin.
 * @returns {Promise<Client[]>}
 */
export async function getClients() {
  if (USE_MOCK_JSON) {
    return mergeAllClientsForInvoice();
  }

  try {
    const res = await fetch(`${API_BASE_URL}/clients`, {
      headers: { ...authHeaders(), "Content-Type": "application/json" },
    });
    if (!res.ok) throw new Error("Erreur API clients");
    const list = await res.json();
    const api = Array.isArray(list) ? list.map(normalizeClient) : [];
    const created = loadCreatedClientsFromStorage();
    const byId = new Map();
    [...api, ...created].forEach((c) => {
      if (c.id === "" || c.id == null) return;
      byId.set(String(c.id), c);
    });
    return Array.from(byId.values());
  } catch {
    // API indisponible : fallback registre CRM (mock / localStorage)
    return mergeAllClientsForInvoice();
  }
}

/**
 * Détail d'un client (équivalent lecture BDD par id).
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
  if (!res.ok) {
    const found = loadCreatedClientsFromStorage().find((c) => String(c.id) === String(id));
    if (found) return normalizeClient(found);
    throw new Error("Erreur API client");
  }
  const raw = await res.json();
  return normalizeClient(raw);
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
