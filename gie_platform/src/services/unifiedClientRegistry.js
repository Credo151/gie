import { SAMPLE_CRM_CLIENTS } from "../mocks/crmClientsSample";
import { formatClientMatricule, resolveBillingCountryIso2 } from "../utils/countryIso";
import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { operationalScopeHeaders } from "./subsidiaryContext";

const LS_CREATED_KEY = "gie_crm_created_clients";
const LS_HIDDEN_KEY = "gie_crm_hidden_client_ids";

function loadHiddenIds() {
  try {
    const raw = localStorage.getItem(LS_HIDDEN_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr.map(String) : []);
  } catch {
    return new Set();
  }
}

function saveHiddenIds(set) {
  localStorage.setItem(LS_HIDDEN_KEY, JSON.stringify([...set]));
}

/** Même logique que {@link normalizeClient} dans clientService (évite import circulaire). */
function normalizeInvoiceClient(raw) {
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

export const CLIENTS_UPDATED_EVENT = "gie-clients-updated";

export function notifyClientsUpdated() {
  window.dispatchEvent(new Event(CLIENTS_UPDATED_EVENT));
}

export function loadCreatedClientsFromStorage() {
  try {
    const raw = localStorage.getItem(LS_CREATED_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.map((c) => normalizeInvoiceClient(c));
  } catch {
    return [];
  }
}

function saveCreatedClientsToStorage(list) {
  localStorage.setItem(LS_CREATED_KEY, JSON.stringify(list));
}

/** Nom affiché liste / fiche : contact uniquement (pas l'entreprise). */
function crmListContactName(n) {
  const c = String(n.crmExtended?.billing?.contactName || "").trim();
  if (c) return c;
  const ent = String(n.crmExtended?.billing?.entreprise || "").trim();
  const nom = String(n.nom || "").trim();
  if (!nom) return "—";
  if (!ent) return nom;
  const nl = nom.toLowerCase();
  const el = ent.toLowerCase();
  if (nl.endsWith(el)) {
    const stripped = nom.slice(0, nom.length - ent.length).replace(/\s+$/g, "").trim();
    if (stripped.length > 0) return stripped;
  }
  return nom;
}

function crmListEntreprise(n) {
  return String(n.crmExtended?.billing?.entreprise || "").trim();
}

/** Contact affiché (hors entreprise), pour en-tête fiche client ou liste. */
export function getClientDisplayContactName(client) {
  return crmListContactName(normalizeInvoiceClient(client));
}

/** Ligne tableau CRM (liste clients). */
export function invoiceClientToCrmRow(c) {
  const n = normalizeInvoiceClient(c);
  const countryIso2 = resolveBillingCountryIso2(n);
  const matricule = formatClientMatricule(countryIso2, n.id);
  const groupeSlug = String(n.crmExtended?.other?.groupeClient || "").trim();
  return {
    id: n.id,
    matricule,
    countryIso2,
    fullName: crmListContactName(n),
    entreprise: crmListEntreprise(n),
    avatarUrl: n.avatarUrl || "",
    address: n.adresse,
    email: n.email,
    phone: n.telephone,
    groupeSlug,
  };
}

async function fetchJsonClientsRaw() {
  if (!USE_MOCK_JSON) return [];
  const res = await fetch("/data/clients.json");
  if (!res.ok) return [];
  const list = await res.json();
  return Array.isArray(list) ? list : [];
}

function sampleCrmAsInvoiceClients() {
  return SAMPLE_CRM_CLIENTS.map((row) =>
    normalizeInvoiceClient({
      id: row.id,
      nom: row.fullName,
      adresse: row.address,
      telephone: row.phone,
      email: row.email,
      entrepotId: "",
      avatarUrl: row.avatarUrl,
      crmExtended: row.crmExtended,
    })
  );
}

/**
 * Tous les clients au format facturation (autocomplete + getClientById).
 * Mode API : source = backend. Mode mock : JSON + échantillon + localStorage.
 */
export async function mergeAllClientsForInvoice() {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/clients`, {
      headers: { ...operationalScopeHeaders(), "Content-Type": "application/json" },
    });
    if (!res.ok) throw new Error("Erreur API clients");
    const list = await res.json();
    return (Array.isArray(list) ? list : []).map((r) => normalizeInvoiceClient(r));
  }

  const fromJson = (await fetchJsonClientsRaw()).map((r) => normalizeInvoiceClient(r));
  const fromSample = sampleCrmAsInvoiceClients();
  const fromLs = loadCreatedClientsFromStorage();
  const byId = new Map();
  [...fromJson, ...fromSample, ...fromLs].forEach((c) => {
    if (c.id === "" || c.id == null) return;
    byId.set(String(c.id), c);
  });
  const hidden = loadHiddenIds();
  return Array.from(byId.values()).filter((c) => !hidden.has(String(c.id)));
}

/** Lignes pour la page Liste des clients CRM. */
export async function getCrmListRows() {
  const invoices = await mergeAllClientsForInvoice();
  return invoices.map(invoiceClientToCrmRow);
}

export async function computeNextClientId() {
  const all = await mergeAllClientsForInvoice();
  const maxId = all.reduce((m, c) => {
    const n = Number(c.id);
    return Number.isFinite(n) ? Math.max(m, n) : m;
  }, 0);
  return maxId + 1;
}

/**
 * Enregistre un client créé depuis le CRM.
 * @param {import('./clientService').Client} client — déjà normalisé, avec id unique
 */
export function appendCreatedClient(client) {
  if (!USE_MOCK_JSON) {
    notifyClientsUpdated();
    return;
  }
  const n = normalizeInvoiceClient(client);
  const cur = loadCreatedClientsFromStorage();
  saveCreatedClientsToStorage([...cur, n]);
  notifyClientsUpdated();
}

/**
 * Crée ou met à jour un client (mock localStorage uniquement).
 */
export function upsertCreatedClient(client) {
  if (!USE_MOCK_JSON) {
    notifyClientsUpdated();
    return;
  }
  const n = normalizeInvoiceClient(client);
  if (n.id === "" || n.id == null) return;
  const cur = loadCreatedClientsFromStorage();
  const idStr = String(n.id);
  const idx = cur.findIndex((c) => String(c.id) === idStr);
  const next = idx >= 0 ? cur.map((c, i) => (i === idx ? n : c)) : [...cur, n];
  saveCreatedClientsToStorage(next);
  notifyClientsUpdated();
}

/** Ajoute plusieurs clients CRM (mock). */
export function appendCreatedClientsBatch(clients) {
  if (!USE_MOCK_JSON) {
    notifyClientsUpdated();
    return;
  }
  if (!clients || !clients.length) return;
  const cur = loadCreatedClientsFromStorage();
  const added = clients.map((c) => normalizeInvoiceClient(c));
  saveCreatedClientsToStorage([...cur, ...added]);
  notifyClientsUpdated();
}

export function removeCreatedClientIfExists(id) {
  if (!USE_MOCK_JSON) return false;
  const cur = loadCreatedClientsFromStorage();
  const next = cur.filter((c) => String(c.id) !== String(id));
  if (next.length === cur.length) return false;
  saveCreatedClientsToStorage(next);
  notifyClientsUpdated();
  return true;
}

/** Retire un client de la liste unifiée (CRM + factures). */
export function deleteClientFromUnifiedList(id) {
  if (!USE_MOCK_JSON) {
    notifyClientsUpdated();
    return;
  }
  const cur = loadCreatedClientsFromStorage();
  saveCreatedClientsToStorage(cur.filter((c) => String(c.id) !== String(id)));
  const hidden = loadHiddenIds();
  hidden.add(String(id));
  saveHiddenIds(hidden);
  notifyClientsUpdated();
}
