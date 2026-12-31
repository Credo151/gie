import { SAMPLE_CLIENT_GROUPS } from "../mocks/crmClientGroupsSample";
import {
  mergeAllClientsForInvoice,
  invoiceClientToCrmRow,
  CLIENTS_UPDATED_EVENT,
} from "./unifiedClientRegistry";
import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { operationalScopeHeaders } from "./subsidiaryContext";
import { getFactures } from "./factureService";
import { formatCurrency, resolveCompanyCurrency } from "../utils/currency";
import { getFiscalConfig } from "./fiscalConfigService";
import { computeInvoiceTotals } from "../utils/crmInvoices";

const LS_KEY = "gie_crm_client_groups";
export const GROUPS_UPDATED_EVENT = "gie-crm-groups-updated";

/** Seed démo : slugs stables pour rattacher les clients existants. */
const SEED_GROUPS = [
  { id: 1, name: "Groupe par défaut", slug: "defaut", status: "Actif" },
  { id: 2, name: "Groupe A", slug: "a", status: "Actif" },
  { id: 3, name: "Groupe B", slug: "b", status: "Inactif" },
  { id: 4, name: "Groupe C", slug: "c", status: "Actif" },
  { id: 5, name: "Groupe VIP", slug: "vip", status: "Actif" },
];

/** @deprecated Conservé pour compat ; préférer getGroups() / slug sur chaque groupe. */
export const GROUPE_CLIENT_SLUG_TO_ID = Object.freeze({
  defaut: 1,
  a: 2,
  b: 3,
  c: 4,
  vip: 5,
});

function authHeaders() {
  return operationalScopeHeaders();
}

function notifyGroupsUpdated() {
  window.dispatchEvent(new Event(GROUPS_UPDATED_EVENT));
}

function notifyClientsUpdated() {
  window.dispatchEvent(new Event(CLIENTS_UPDATED_EVENT));
}

function slugify(name) {
  return (
    String(name || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "groupe"
  );
}

function normalizeGroup(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = Number(raw.id);
  if (!Number.isFinite(id)) return null;
  const name = String(raw.name || "").trim() || `Groupe ${id}`;
  const slug = String(raw.slug || slugify(name)).trim() || slugify(name);
  const status = raw.status === "Inactif" ? "Inactif" : "Actif";
  const group = { id, name, slug, status };
  if (raw.clientCount != null) group.clientCount = Number(raw.clientCount) || 0;
  if (Array.isArray(raw.documents)) group.documents = raw.documents;
  return group;
}

function loadGroupsFromStorage() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const list = parsed.map(normalizeGroup).filter(Boolean);
    return list.length ? list : null;
  } catch {
    return null;
  }
}

function saveGroupsToStorage(list) {
  const normalized = list.map(normalizeGroup).filter(Boolean);
  localStorage.setItem(LS_KEY, JSON.stringify(normalized));
  return normalized;
}

function ensureUniqueSlug(slug, groups, excludeId = null) {
  let base = slug || "groupe";
  let candidate = base;
  let n = 2;
  const taken = (s) =>
    groups.some(
      (g) => g.slug === s && (excludeId == null || Number(g.id) !== Number(excludeId)),
    );
  while (taken(candidate)) {
    candidate = `${base}-${n}`;
    n += 1;
  }
  return candidate;
}

let groupsCache = null;

async function fetchGroupsFromApi() {
  const res = await fetch(`${API_BASE_URL}/client-groups`, {
    headers: { ...authHeaders(), "Content-Type": "application/json" },
  });
  if (!res.ok) throw new Error("Erreur API groupes clients");
  const list = await res.json();
  groupsCache = (Array.isArray(list) ? list : []).map(normalizeGroup).filter(Boolean);
  return groupsCache;
}

/** Liste des groupes (hors comptage membres en mock ; avec clientCount en API). */
export function getGroups() {
  if (!USE_MOCK_JSON) {
    return groupsCache || [];
  }
  const stored = loadGroupsFromStorage();
  if (stored) return stored;
  const seeded = SEED_GROUPS.map((g) => ({ ...g }));
  saveGroupsToStorage(seeded);
  return seeded;
}

export async function loadGroups() {
  if (!USE_MOCK_JSON) {
    return fetchGroupsFromApi();
  }
  return getGroups();
}

export function getActiveGroups() {
  return getGroups().filter((g) => g.status === "Actif");
}

export function getGroupById(id) {
  return getGroups().find((g) => Number(g.id) === Number(id)) || null;
}

export function getGroupBySlug(slug) {
  const s = String(slug || "").trim();
  if (!s) return null;
  return getGroups().find((g) => g.slug === s) || null;
}

export function getGroupLabelBySlug(slug) {
  const g = getGroupBySlug(slug);
  return g?.name || "";
}

function nextGroupId(groups) {
  return groups.reduce((m, g) => Math.max(m, Number(g.id) || 0), 0) + 1;
}

export async function createGroup({ name, status = "Actif" } = {}) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/client-groups`, {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ name, status }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Erreur création groupe");
    }
    const group = normalizeGroup(await res.json());
    await fetchGroupsFromApi();
    notifyGroupsUpdated();
    return group;
  }

  const groups = getGroups();
  const trimmed = String(name || "").trim();
  if (!trimmed) throw new Error("Le nom du groupe est requis");
  const id = nextGroupId(groups);
  const slug = ensureUniqueSlug(slugify(trimmed), groups);
  const group = normalizeGroup({ id, name: trimmed, slug, status });
  saveGroupsToStorage([...groups, group]);
  notifyGroupsUpdated();
  return group;
}

export async function updateGroup(id, patch = {}) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/client-groups/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Erreur mise à jour groupe");
    }
    const group = normalizeGroup(await res.json());
    await fetchGroupsFromApi();
    notifyGroupsUpdated();
    return group;
  }

  const groups = getGroups();
  const idx = groups.findIndex((g) => Number(g.id) === Number(id));
  if (idx < 0) throw new Error("Groupe introuvable");
  const current = groups[idx];
  const name =
    patch.name != null ? String(patch.name).trim() || current.name : current.name;
  // Slug stable sauf override explicite (évite de décrocher les membres).
  let slug = current.slug;
  if (patch.slug != null && String(patch.slug).trim()) {
    slug = ensureUniqueSlug(String(patch.slug).trim(), groups, id);
  }
  const status =
    patch.status != null
      ? patch.status === "Inactif"
        ? "Inactif"
        : "Actif"
      : current.status;
  const next = normalizeGroup({ id: current.id, name, slug, status });
  const list = groups.map((g, i) => (i === idx ? next : g));
  saveGroupsToStorage(list);
  notifyGroupsUpdated();
  return next;
}

export async function deleteGroup(id) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/client-groups/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Erreur suppression groupe");
    }
    await fetchGroupsFromApi();
    notifyGroupsUpdated();
    return true;
  }

  const groups = getGroups();
  const target = groups.find((g) => Number(g.id) === Number(id));
  if (!target) return false;
  saveGroupsToStorage(groups.filter((g) => g !== target));
  const all = await mergeAllClientsForInvoice();
  const { updateClient } = await import("./clientService");
  for (const client of all) {
    if (String(client.crmExtended?.other?.groupeClient || "").trim() !== target.slug) continue;
    const other = { ...(client.crmExtended?.other || {}) };
    delete other.groupeClient;
    await updateClient(client.id, {
      ...client,
      crmExtended: { ...(client.crmExtended || {}), other },
    });
  }
  notifyClientsUpdated();
  notifyGroupsUpdated();
  return true;
}

export async function toggleGroupStatus(id) {
  const g = getGroupById(id) || (await loadGroups()).find((x) => Number(x.id) === Number(id));
  if (!g) throw new Error("Groupe introuvable");
  return updateGroup(id, {
    status: g.status === "Actif" ? "Inactif" : "Actif",
  });
}

/**
 * Ajoute des clients existants au groupe (depuis la fiche groupe).
 * @param {number|string} groupId
 * @param {Array<number|string>} clientIds
 */
export async function addMembersToGroup(groupId, clientIds = []) {
  const ids = (Array.isArray(clientIds) ? clientIds : []).map(String).filter(Boolean);
  if (!ids.length) throw new Error("Aucun client sélectionné");

  if (!USE_MOCK_JSON) {
    const res = await fetch(
      `${API_BASE_URL}/client-groups/${encodeURIComponent(groupId)}/members`,
      {
        method: "POST",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ clientIds: ids.map(Number) }),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Impossible d'ajouter les membres");
    }
    const result = await res.json();
    notifyClientsUpdated();
    notifyGroupsUpdated();
    return result;
  }

  const group = getGroupById(groupId);
  if (!group) throw new Error("Groupe introuvable");
  const { getClientById, updateClient } = await import("./clientService");
  for (const id of ids) {
    const client = await getClientById(id);
    if (!client) continue;
    const crmExtended = {
      ...(client.crmExtended || {}),
      other: { ...(client.crmExtended?.other || {}), groupeClient: group.slug },
    };
    await updateClient(id, { ...client, crmExtended });
  }
  notifyClientsUpdated();
  notifyGroupsUpdated();
  return { groupId, slug: group.slug };
}

/** Retire un client du groupe sans le supprimer. */
export async function removeMemberFromGroup(groupId, clientId) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(
      `${API_BASE_URL}/client-groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(clientId)}`,
      { method: "DELETE", headers: authHeaders() },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Impossible de retirer le membre");
    }
    const result = await res.json();
    notifyClientsUpdated();
    notifyGroupsUpdated();
    return result;
  }

  const { getClientById, updateClient } = await import("./clientService");
  const client = await getClientById(clientId);
  if (!client) throw new Error("Client introuvable");
  const other = { ...(client.crmExtended?.other || {}) };
  delete other.groupeClient;
  await updateClient(clientId, {
    ...client,
    crmExtended: { ...(client.crmExtended || {}), other },
  });
  notifyClientsUpdated();
  notifyGroupsUpdated();
  return true;
}

const groupNameKey = (name) =>
  String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

/**
 * Import CSV (colonnes name/Nom et status/Statut, comme l'export).
 * Un groupe dont le nom existe déjà est ignoré.
 * @returns {Promise<{ created: object[], duplicates: string[], invalid: number }>}
 */
export async function importGroups(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const existing = new Set((await loadGroups()).map((g) => groupNameKey(g.name)));
  const created = [];
  const duplicates = [];
  let invalid = 0;
  for (const r of list) {
    const name = String(r.name || r.Nom || r.nom || "").trim();
    if (!name) {
      invalid += 1;
      continue;
    }
    const key = groupNameKey(name);
    if (existing.has(key)) {
      duplicates.push(name);
      continue;
    }
    existing.add(key);
    const status = String(r.status || r.Statut || r.statut || "Actif").trim();
    created.push(
      await createGroup({
        name,
        status: status === "Inactif" ? "Inactif" : "Actif",
      }),
    );
  }
  return { created, duplicates, invalid };
}

async function memberCountsBySlug() {
  const all = await mergeAllClientsForInvoice();
  const counts = {};
  for (const c of all) {
    const slug = String(c.crmExtended?.other?.groupeClient || "").trim();
    if (!slug) continue;
    counts[slug] = (counts[slug] || 0) + 1;
  }
  return counts;
}

/** Lignes liste « Groupes de clients » avec effectifs. */
export async function getClientGroupsListRows() {
  if (!USE_MOCK_JSON) {
    const groups = await fetchGroupsFromApi();
    return groups.map((g) => ({
      ...g,
      clientCount: g.clientCount || 0,
    }));
  }
  const groups = getGroups();
  const counts = await memberCountsBySlug();
  return groups.map((g) => ({
    ...g,
    clientCount: counts[g.slug] || 0,
  }));
}

function moneyLabel(amount) {
  return formatCurrency(
    Math.max(0, Number(amount) || 0),
    resolveCompanyCurrency(getFiscalConfig()),
  );
}

function facturesForMembers(memberIds, memberNames, factures) {
  const idSet = new Set(memberIds.map(String));
  const nameSet = new Set(
    memberNames.map((n) => String(n || "").trim().toLowerCase()).filter(Boolean),
  );
  return (factures || []).filter((f) => {
    if (f.clientId != null && idSet.has(String(f.clientId))) return true;
    const fc = String(f.client || "").trim().toLowerCase();
    return Boolean(fc && nameSet.has(fc));
  });
}

function computeGroupStats(invoices) {
  const { paid, due, discount } = computeInvoiceTotals(invoices);
  return {
    wallet: moneyLabel(0),
    expenses: moneyLabel(paid),
    totalDue: moneyLabel(due),
    discount: moneyLabel(discount),
  };
}

/**
 * Détail groupe : membres = clients dont le slug groupe correspond.
 * Factures / docs / stats dérivés des données réelles (plus de mocks DEMO_*).
 * @param {string|number} rawId
 */
export async function getGroupDetailForPage(rawId) {
  const id = Number(rawId);
  if (Number.isNaN(id)) return null;

  if (!USE_MOCK_JSON) {
    await fetchGroupsFromApi();
  }

  let group = getGroupById(id);
  if (!USE_MOCK_JSON) {
    try {
      const res = await fetch(`${API_BASE_URL}/client-groups/${encodeURIComponent(id)}`, {
        headers: authHeaders(),
      });
      if (res.ok) {
        group = normalizeGroup(await res.json()) || group;
      }
    } catch {
      /* keep cache */
    }
  }
  if (!group) {
    const legacy = SAMPLE_CLIENT_GROUPS.find((g) => g.id === id);
    if (!legacy) return null;
    group = normalizeGroup(legacy);
  }
  if (!group) return null;

  const all = await mergeAllClientsForInvoice();
  const memberClients = all.filter(
    (c) => String(c.crmExtended?.other?.groupeClient || "").trim() === group.slug,
  );
  const members = memberClients.map((c) => invoiceClientToCrmRow(c));

  let factures = [];
  try {
    factures = await getFactures();
  } catch {
    factures = [];
  }
  const invoices = facturesForMembers(
    memberClients.map((c) => c.id),
    memberClients.flatMap((c) => [
      c.nom,
      c.crmExtended?.billing?.contactName,
      c.crmExtended?.billing?.entreprise,
    ]),
    factures,
  ).map((f) => ({
    ...f,
    facture: f.facture || f.nom || `F-${f.id}`,
    client: f.client || "",
    date: f.date || "",
    total: f.total || "",
    statut: f.statut || "",
  }));

  const groupDocumentsRaw = Array.isArray(group.documents) ? group.documents : [];
  const documents = [];
  for (const d of groupDocumentsRaw) {
    documents.push({
      id: d.id || `g-${group.id}-${d.name}`,
      name: d.name || "Document",
      date: d.date || "",
      type: d.type || "Document",
      scope: "group",
      fileDataUrl: d.fileDataUrl || null,
    });
  }
  for (const c of memberClients) {
    const docs = Array.isArray(c.crmExtended?.documents) ? c.crmExtended.documents : [];
    for (const d of docs) {
      documents.push({
        id: d.id || `${c.id}-${d.name}`,
        name: d.name || "Document",
        date: d.date || "",
        type: d.type || "Document",
        scope: "client",
        clientId: c.id,
        clientName: c.nom,
        fileDataUrl: d.fileDataUrl || null,
      });
    }
  }

  return {
    ...group,
    documents: groupDocumentsRaw,
    clientCount: members.length,
    displayId: `G-${String(group.id).padStart(4, "0")}`,
    memberClients,
    stats: computeGroupStats(invoices),
    members,
    invoices,
    documentRows: documents,
  };
}
