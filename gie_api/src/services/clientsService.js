import { many, one, run, tx } from "../db/client.js";

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function parseCrmExtended(raw) {
  if (!raw) return undefined;
  if (typeof raw === "object") return raw;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export function mapClientRow(row) {
  if (!row) return null;
  const client = {
    id: row.id,
    nom: row.nom || "",
    adresse: row.adresse || "",
    telephone: row.telephone || "",
    email: row.email || "",
    entrepotId: row.entrepot_id || "",
  };
  if (row.avatar_url) client.avatarUrl = row.avatar_url;
  const crmExtended = parseCrmExtended(row.crm_extended_json);
  if (crmExtended) client.crmExtended = crmExtended;
  if (row.created_at) client.createdAt = row.created_at;
  if (row.updated_at) client.updatedAt = row.updated_at;
  return client;
}

function normalizePayload(payload = {}, existing = {}) {
  const crmExtended =
    payload.crmExtended !== undefined
      ? payload.crmExtended
      : existing.crmExtended;

  return {
    nom: String(payload.nom ?? existing.nom ?? "").trim(),
    adresse: String(
      payload.adresse ?? payload.address ?? existing.adresse ?? "",
    ).trim(),
    telephone: String(
      payload.telephone ?? payload.phone ?? payload.tel ?? existing.telephone ?? "",
    ).trim(),
    email: String(payload.email ?? payload.mail ?? existing.email ?? "").trim(),
    entrepotId: String(
      payload.entrepotId ??
        payload.entrepot_id ??
        payload.warehouseId ??
        existing.entrepotId ??
        "",
    ).trim(),
    avatarUrl: String(
      payload.avatarUrl ?? payload.avatar ?? existing.avatarUrl ?? "",
    ).trim(),
    crmExtended:
      crmExtended && typeof crmExtended === "object" ? crmExtended : null,
  };
}

function clientParams(fields, extra = {}) {
  return {
    ...extra,
    nom: fields.nom,
    adresse: fields.adresse || null,
    telephone: fields.telephone || null,
    email: fields.email || null,
    entrepotId: fields.entrepotId || null,
    avatarUrl: fields.avatarUrl || null,
    crmExtendedJson: fields.crmExtended
      ? JSON.stringify(fields.crmExtended)
      : null,
  };
}

export async function listClients(companyId) {
  const rows = await many(
    `SELECT * FROM clients
     WHERE company_id = ? AND deleted_at IS NULL
     ORDER BY lower(nom) ASC, id ASC`,
    [companyId],
  );
  return rows.map(mapClientRow);
}

export async function getClientById(id, companyId) {
  const row = await one(
    `SELECT * FROM clients
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [Number(id), companyId],
  );
  return mapClientRow(row);
}

export async function createClient(companyId, payload) {
  const fields = normalizePayload(payload);
  if (!fields.nom) throw httpError(400, "Le nom du client est requis");
  if (!fields.email && !fields.telephone) {
    throw httpError(400, "Un e-mail ou un téléphone est requis");
  }

  const { id } = await run(
    `INSERT INTO clients (
      company_id, nom, adresse, telephone, email, entrepot_id, avatar_url, crm_extended_json
    ) VALUES (
      @companyId, @nom, @adresse, @telephone, @email, @entrepotId, @avatarUrl, @crmExtendedJson
    )`,
    clientParams(fields, { companyId }),
  );

  return getClientById(id, companyId);
}

export async function createClientsBatch(companyId, items) {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return [];

  const created = [];
  await tx(async (db) => {
    for (const item of list) {
      const fields = normalizePayload(item);
      if (!fields.nom) continue;
      const result = await db.run(
        `INSERT INTO clients (
          company_id, nom, adresse, telephone, email, entrepot_id, avatar_url, crm_extended_json
        ) VALUES (
          @companyId, @nom, @adresse, @telephone, @email, @entrepotId, @avatarUrl, @crmExtendedJson
        )`,
        clientParams(fields, { companyId }),
      );
      created.push(result.id);
    }
  });

  const all = await listClients(companyId);
  const idSet = new Set(created.map(Number));
  return all.filter((c) => idSet.has(Number(c.id)));
}

export async function updateClient(id, companyId, payload) {
  const clientId = Number(id);
  const existing = await getClientById(clientId, companyId);
  if (!existing) throw httpError(404, "Client introuvable");

  const fields = normalizePayload(payload, existing);
  if (!fields.nom) throw httpError(400, "Le nom du client est requis");
  if (!fields.email && !fields.telephone) {
    throw httpError(400, "Un e-mail ou un téléphone est requis");
  }

  await run(
    `UPDATE clients SET
      nom = @nom,
      adresse = @adresse,
      telephone = @telephone,
      email = @email,
      entrepot_id = @entrepotId,
      avatar_url = @avatarUrl,
      crm_extended_json = @crmExtendedJson,
      updated_at = CURRENT_TIMESTAMP
     WHERE id = @id AND company_id = @companyId AND deleted_at IS NULL`,
    clientParams(fields, { id: clientId, companyId }),
  );

  return getClientById(clientId, companyId);
}

export async function deleteClient(id, companyId) {
  const clientId = Number(id);
  const existing = await getClientById(clientId, companyId);
  if (!existing) throw httpError(404, "Client introuvable");

  await run(
    `UPDATE clients
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [clientId, companyId],
  );

  return { id: clientId, deleted: true };
}

export async function replaceCompanyClients(companyId, clients) {
  const list = Array.isArray(clients) ? clients : [];

  await tx(async (db) => {
    await db.run(`DELETE FROM clients WHERE company_id = ?`, [companyId]);
    for (const item of list) {
      const fields = normalizePayload(item);
      if (!fields.nom) continue;
      const params = clientParams(fields, {
        companyId,
        id: item.id != null ? Number(item.id) : undefined,
      });
      if (params.id != null && Number.isFinite(params.id)) {
        await db.run(
          `INSERT INTO clients (
            id, company_id, nom, adresse, telephone, email, entrepot_id, avatar_url, crm_extended_json
          ) VALUES (
            @id, @companyId, @nom, @adresse, @telephone, @email, @entrepotId, @avatarUrl, @crmExtendedJson
          )`,
          params,
        );
      } else {
        await db.run(
          `INSERT INTO clients (
            company_id, nom, adresse, telephone, email, entrepot_id, avatar_url, crm_extended_json
          ) VALUES (
            @companyId, @nom, @adresse, @telephone, @email, @entrepotId, @avatarUrl, @crmExtendedJson
          )`,
          params,
        );
      }
    }
  });

  return listClients(companyId);
}

/** Liste statique d'entrepôts (référentiel facturation / CRM). */
export const ENTREPOT_OPTIONS = [
  { id: "benin", label: "Bénin" },
  { id: "togo", label: "Togo" },
  { id: "cote-ivoire", label: "Côte d'Ivoire" },
  { id: "senegal", label: "Sénégal" },
];

export function listEntrepots() {
  return ENTREPOT_OPTIONS.map((e) => ({ ...e }));
}
