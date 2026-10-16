import { SAMPLE_CLIENT_GROUPS } from "../mocks/crmClientGroupsSample";
import {
  DEMO_GROUP_STATS,
  DEMO_GROUP_INVOICES,
  DEMO_GROUP_DOCUMENTS,
} from "../mocks/crmGroupDetailSample";
import { mergeAllClientsForInvoice, invoiceClientToCrmRow } from "./unifiedClientRegistry";

const LS_KEY = "gie_crm_client_groups";
export const GROUPS_UPDATED_EVENT = "gie-crm-groups-updated";

/** Seed démo : slugs stables pour rattacher les clients existants. */
const SEED_GROUPS = [
  { id: 1, name: "Groupe par défaut", slug: "defaut", status: "Actif" },
  { id: 2, name: "Groupe A", slug: "a", status: "Actif" },
  { id: 3, name: "Groupe B", slug: "b", status: "Inactif" },
  { id: 4, name: "Groupe C", slug: "c", status: "Actif" },
  { id: 5, name: "Groupe VIP", slug: "vip", status: "Inactif" },
];

/** @deprecated Conservé pour compat ; préférer getGroups() / slug sur chaque groupe. */
export const GROUPE_CLIENT_SLUG_TO_ID = Object.freeze({
  defaut: 1,
  a: 2,
  b: 3,
  c: 4,
  vip: 5,
});

function notifyGroupsUpdated() {
  window.dispatchEvent(new Event(GROUPS_UPDATED_EVENT));
}

function slugify(name) {
  return String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "groupe";
}

function normalizeGroup(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = Number(raw.id);
  if (!Number.isFinite(id)) return null;
  const name = String(raw.name || "").trim() || `Groupe ${id}`;
  const slug = String(raw.slug || slugify(name)).trim() || slugify(name);
  const status = raw.status === "Inactif" ? "Inactif" : "Actif";
  return { id, name, slug, status };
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

/** Liste des groupes (hors comptage membres). */
export function getGroups() {
  const stored = loadGroupsFromStorage();
  if (stored) return stored;
  const seeded = SEED_GROUPS.map((g) => ({ ...g }));
  saveGroupsToStorage(seeded);
  return seeded;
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

export function createGroup({ name, status = "Actif" } = {}) {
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

export function updateGroup(id, patch = {}) {
  const groups = getGroups();
  const idx = groups.findIndex((g) => Number(g.id) === Number(id));
  if (idx < 0) throw new Error("Groupe introuvable");
  const current = groups[idx];
  const name =
    patch.name != null ? String(patch.name).trim() || current.name : current.name;
  let slug = current.slug;
  if (patch.name != null && String(patch.name).trim()) {
    slug = ensureUniqueSlug(slugify(name), groups, id);
  }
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

export function deleteGroup(id) {
  const groups = getGroups();
  const next = groups.filter((g) => Number(g.id) !== Number(id));
  if (next.length === groups.length) return false;
  saveGroupsToStorage(next);
  notifyGroupsUpdated();
  return true;
}

export function toggleGroupStatus(id) {
  const g = getGroupById(id);
  if (!g) throw new Error("Groupe introuvable");
  return updateGroup(id, {
    status: g.status === "Actif" ? "Inactif" : "Actif",
  });
}

export function importGroups(rows) {
  if (!Array.isArray(rows) || !rows.length) return [];
  const groups = getGroups();
  const created = [];
  for (const r of rows) {
    const name = String(r.name || r.Nom || "").trim();
    if (!name) continue;
    const status = r.status || r.Statut || "Actif";
    const id = nextGroupId([...groups, ...created]);
    const slug = ensureUniqueSlug(slugify(name), [...groups, ...created]);
    created.push(
      normalizeGroup({
        id,
        name,
        slug,
        status: status === "Inactif" ? "Inactif" : "Actif",
      }),
    );
  }
  if (!created.length) return [];
  saveGroupsToStorage([...groups, ...created]);
  notifyGroupsUpdated();
  return created;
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
  const groups = getGroups();
  const counts = await memberCountsBySlug();
  return groups.map((g) => ({
    ...g,
    clientCount: counts[g.slug] || 0,
  }));
}

/**
 * Détail groupe : membres = clients dont le slug groupe correspond.
 * @param {string|number} rawId
 */
export async function getGroupDetailForPage(rawId) {
  const id = Number(rawId);
  if (Number.isNaN(id)) return null;
  const base = getGroupById(id);
  if (!base) {
    // Fallback sample (anciennes URLs) si jamais
    const legacy = SAMPLE_CLIENT_GROUPS.find((g) => g.id === id);
    if (!legacy) return null;
  }
  const group = base || normalizeGroup(SAMPLE_CLIENT_GROUPS.find((g) => g.id === id));
  if (!group) return null;

  const all = await mergeAllClientsForInvoice();
  const members = all
    .filter(
      (c) => String(c.crmExtended?.other?.groupeClient || "").trim() === group.slug,
    )
    .map((c) => invoiceClientToCrmRow(c));

  const displayId =
    group.id === 1 ? "32ju76" : `G-${String(group.id).padStart(4, "0")}`;

  return {
    ...group,
    clientCount: members.length,
    displayId,
    stats: { ...DEMO_GROUP_STATS },
    members,
    invoices: [...DEMO_GROUP_INVOICES],
    documents: [...DEMO_GROUP_DOCUMENTS],
  };
}
