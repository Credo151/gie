import { many, one, run, tx } from "../db/client.js";
import { getClientById } from "./clientsService.js";
import { crmScope } from "./crmRegistry.js";

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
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

function parseDocuments(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function mapGroupRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name || "",
    slug: row.slug || "",
    status: row.status === "Inactif" ? "Inactif" : "Actif",
    documents: parseDocuments(row.documents_json),
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

/**
 * Les groupes supprimés gardent leur slug : l'index unique (company_id, slug)
 * les couvre, et un slug recyclé rattacherait d'anciens membres au nouveau groupe.
 */
async function ensureUniqueSlug(companyId, slug, excludeId = null) {
  const scope = await crmScope(companyId);
  const base = slug || "groupe";
  let candidate = base;
  let n = 2;
  for (;;) {
    const existing =
      excludeId == null
        ? await one(
            `SELECT id FROM client_groups WHERE company_id IN (${scope.clause}) AND slug = ?`,
            [...scope.params, candidate],
          )
        : await one(
            `SELECT id FROM client_groups WHERE company_id IN (${scope.clause}) AND slug = ? AND id != ?`,
            [...scope.params, candidate, Number(excludeId)],
          );
    if (!existing) return candidate;
    candidate = `${base}-${n}`;
    n += 1;
  }
}

function parseExtended(raw) {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

/** Remplace (ou retire si `nextSlug` est null) le groupe de tous ses membres. */
async function reassignGroupMembers(db, companyId, fromSlug, nextSlug) {
  const scope = await crmScope(companyId);
  const rows = await db.many(
    `SELECT id, crm_extended_json FROM clients
     WHERE company_id IN (${scope.clause}) AND deleted_at IS NULL AND crm_extended_json IS NOT NULL`,
    scope.params,
  );
  let count = 0;
  for (const row of rows) {
    const ext = parseExtended(row.crm_extended_json);
    if (String(ext?.other?.groupeClient || "").trim() !== fromSlug) continue;
    const other = { ...(ext.other || {}) };
    if (nextSlug) other.groupeClient = nextSlug;
    else delete other.groupeClient;
    await db.run(
      `UPDATE clients SET crm_extended_json = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [JSON.stringify({ ...ext, other }), row.id],
    );
    count += 1;
  }
  return count;
}

export async function listClientGroups(companyId) {
  const scope = await crmScope(companyId);
  const rows = await many(
    `SELECT * FROM client_groups
     WHERE company_id IN (${scope.clause}) AND deleted_at IS NULL
     ORDER BY lower(name) ASC, id ASC`,
    scope.params,
  );
  return rows.map(mapGroupRow);
}

export async function getClientGroupById(id, companyId) {
  const scope = await crmScope(companyId);
  const row = await one(
    `SELECT * FROM client_groups
     WHERE id = ? AND company_id IN (${scope.clause}) AND deleted_at IS NULL`,
    [Number(id), ...scope.params],
  );
  return mapGroupRow(row);
}

export async function createClientGroup(companyId, payload = {}) {
  const name = String(payload.name || "").trim();
  if (!name) throw httpError(400, "Le nom du groupe est requis");
  const status = payload.status === "Inactif" ? "Inactif" : "Actif";
  const slug = await ensureUniqueSlug(
    companyId,
    String(payload.slug || slugify(name)).trim() || slugify(name),
  );

  const { id } = await run(
    `INSERT INTO client_groups (company_id, name, slug, status)
     VALUES (?, ?, ?, ?)`,
    [companyId, name, slug, status],
  );

  return getClientGroupById(id, companyId);
}

export async function updateClientGroup(id, companyId, payload = {}) {
  const groupId = Number(id);
  const existing = await getClientGroupById(groupId, companyId);
  if (!existing) throw httpError(404, "Groupe introuvable");

  const name =
    payload.name !== undefined
      ? String(payload.name || "").trim()
      : existing.name;
  if (!name) throw httpError(400, "Le nom du groupe est requis");

  const status =
    payload.status !== undefined
      ? payload.status === "Inactif"
        ? "Inactif"
        : "Actif"
      : existing.status;

  // Le slug ne change que s'il est fourni explicitement ; les membres suivent.
  let slug = existing.slug;
  if (payload.slug !== undefined) {
    const raw = String(payload.slug || "").trim();
    slug = await ensureUniqueSlug(companyId, raw || existing.slug, groupId);
  }

  const documents =
    payload.documents !== undefined
      ? Array.isArray(payload.documents)
        ? payload.documents
        : existing.documents
      : existing.documents;

  await tx(async (db) => {
    await db.run(
      `UPDATE client_groups SET
        name = ?, slug = ?, status = ?, documents_json = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND deleted_at IS NULL`,
      [
        name,
        slug,
        status,
        documents?.length ? JSON.stringify(documents) : null,
        groupId,
      ],
    );
    if (slug !== existing.slug) {
      await reassignGroupMembers(db, companyId, existing.slug, slug);
    }
  });

  return getClientGroupById(groupId, companyId);
}

export async function deleteClientGroup(id, companyId) {
  const groupId = Number(id);
  const existing = await getClientGroupById(groupId, companyId);
  if (!existing) throw httpError(404, "Groupe introuvable");

  let detachedCount = 0;
  await tx(async (db) => {
    await db.run(
      `UPDATE client_groups
       SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [groupId],
    );
    detachedCount = await reassignGroupMembers(db, companyId, existing.slug, null);
  });

  return { id: groupId, deleted: true, detachedCount };
}

/**
 * Liste des groupes avec comptage des clients rattachés via
 * crm_extended.other.groupeClient (slug).
 */
export async function listClientGroupsWithCounts(companyId) {
  const groups = await listClientGroups(companyId);
  const scope = await crmScope(companyId);
  const clients = await many(
    `SELECT crm_extended_json FROM clients
     WHERE company_id IN (${scope.clause}) AND deleted_at IS NULL`,
    scope.params,
  );

  const counts = new Map();
  for (const row of clients) {
    try {
      const ext = row.crm_extended_json
        ? JSON.parse(row.crm_extended_json)
        : null;
      const slug = String(ext?.other?.groupeClient || "").trim();
      if (!slug) continue;
      counts.set(slug, (counts.get(slug) || 0) + 1);
    } catch {
      /* ignore */
    }
  }

  return groups.map((g) => ({
    ...g,
    clientCount: counts.get(g.slug) || 0,
  }));
}

/**
 * Rattache des clients existants au groupe (via crmExtended.other.groupeClient).
 */
export async function addMembersToGroup(groupId, companyId, clientIds = []) {
  const group = await getClientGroupById(groupId, companyId);
  if (!group) throw httpError(404, "Groupe introuvable");
  const ids = (Array.isArray(clientIds) ? clientIds : [])
    .map(Number)
    .filter((n) => Number.isFinite(n));
  if (!ids.length) throw httpError(400, "Aucun client sélectionné");

  const scope = await crmScope(companyId);
  const touched = [];
  await tx(async (db) => {
    for (const clientId of [...new Set(ids)]) {
      const row = await db.one(
        `SELECT id, crm_extended_json FROM clients
         WHERE id = ? AND company_id IN (${scope.clause}) AND deleted_at IS NULL`,
        [clientId, ...scope.params],
      );
      if (!row) continue;
      const ext = parseExtended(row.crm_extended_json);
      const other = { ...(ext.other || {}), groupeClient: group.slug };
      await db.run(
        `UPDATE clients SET crm_extended_json = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [JSON.stringify({ ...ext, other }), row.id],
      );
      touched.push(row.id);
    }
  });
  if (!touched.length) throw httpError(404, "Aucun des clients sélectionnés n'a été trouvé");
  const members = [];
  for (const clientId of touched) members.push(await getClientById(clientId, companyId));
  return { groupId: group.id, slug: group.slug, members };
}

/** Retire un client du groupe sans le supprimer. */
export async function removeMemberFromGroup(groupId, companyId, clientId) {
  const group = await getClientGroupById(groupId, companyId);
  if (!group) throw httpError(404, "Groupe introuvable");
  const client = await getClientById(clientId, companyId);
  if (!client) throw httpError(404, "Client introuvable");
  const currentSlug = String(client.crmExtended?.other?.groupeClient || "").trim();
  if (currentSlug && currentSlug !== group.slug) {
    throw httpError(400, "Ce client n'appartient pas à ce groupe");
  }
  const ext = client.crmExtended && typeof client.crmExtended === "object" ? client.crmExtended : {};
  const other = { ...(ext.other && typeof ext.other === "object" ? ext.other : {}) };
  delete other.groupeClient;
  await run(
    `UPDATE clients SET crm_extended_json = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [JSON.stringify({ ...ext, other }), client.id],
  );
  return getClientById(client.id, companyId);
}

export async function replaceCompanyClientGroups(companyId, groups) {
  const list = Array.isArray(groups) ? groups : [];

  await tx(async (db) => {
    await db.run(`DELETE FROM client_groups WHERE company_id = ?`, [companyId]);
    for (const item of list) {
      const name = String(item.name || "").trim();
      if (!name) continue;
      const slug =
        String(item.slug || slugify(name)).trim() || slugify(name);
      const status = item.status === "Inactif" ? "Inactif" : "Actif";
      if (item.id != null && Number.isFinite(Number(item.id))) {
        await db.run(
          `INSERT INTO client_groups (id, company_id, name, slug, status)
           VALUES (?, ?, ?, ?, ?)`,
          [Number(item.id), companyId, name, slug, status],
        );
      } else {
        await db.run(
          `INSERT INTO client_groups (company_id, name, slug, status)
           VALUES (?, ?, ?, ?)`,
          [companyId, name, slug, status],
        );
      }
    }
  });

  return listClientGroups(companyId);
}
