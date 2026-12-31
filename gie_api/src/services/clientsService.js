import { many, one, run, tx } from "../db/client.js";
import { crmScope } from "./crmRegistry.js";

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

/** Un indicatif seul (« +229 ») n'est pas un numéro. */
function normalizeTelephone(raw) {
  const value = String(raw ?? "").trim();
  return value.replace(/\D/g, "").length >= 6 ? value : "";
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
    telephone: normalizeTelephone(
      payload.telephone ?? payload.phone ?? payload.tel ?? existing.telephone,
    ),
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
  const scope = await crmScope(companyId);
  const rows = await many(
    `SELECT * FROM clients
     WHERE company_id IN (${scope.clause}) AND deleted_at IS NULL
     ORDER BY lower(nom) ASC, id ASC`,
    scope.params,
  );
  return rows.map(mapClientRow);
}

export async function getClientById(id, companyId) {
  const scope = await crmScope(companyId);
  const row = await one(
    `SELECT * FROM clients
     WHERE id = ? AND company_id IN (${scope.clause}) AND deleted_at IS NULL`,
    [Number(id), ...scope.params],
  );
  return mapClientRow(row);
}

function duplicateAmong(existing, fields, excludeId = null) {
  const email = emailKey(fields.email);
  const phone = phoneKey(fields.telephone);
  for (const client of existing) {
    if (excludeId != null && Number(client.id) === Number(excludeId)) continue;
    if (email && emailKey(client.email) === email) {
      return `Un client avec cet e-mail existe déjà : « ${client.nom} »`;
    }
    if (phone && phoneKey(client.telephone) === phone) {
      return `Un client avec ce téléphone existe déjà : « ${client.nom} »`;
    }
  }
  return null;
}

export const CLIENTS_BATCH_MAX = 2000;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Message d'erreur de validation, ou null si la fiche est valide. */
function validateClientFields(fields, { checkEmailFormat = true } = {}) {
  if (!fields.nom) return "Le nom du client est requis";
  if (!fields.email && !fields.telephone) {
    return "Un e-mail ou un téléphone est requis";
  }
  if (checkEmailFormat && fields.email && !EMAIL_RE.test(fields.email)) {
    return `Adresse e-mail invalide : ${fields.email}`;
  }
  return null;
}

function emailKey(email) {
  return String(email || "").trim().toLowerCase();
}

/** Les 8 derniers chiffres : « +229 01 97 00 00 00 » et « 0197000000 » se rejoignent. */
function phoneKey(telephone) {
  const digits = String(telephone || "").replace(/\D/g, "");
  return digits.length >= 8 ? digits.slice(-8) : "";
}

export async function createClient(companyId, payload) {
  const fields = normalizePayload(payload);
  const invalid = validateClientFields(fields);
  if (invalid) throw httpError(400, invalid);

  const duplicate = duplicateAmong(await listClients(companyId), fields);
  if (duplicate) throw httpError(409, duplicate);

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

/**
 * Import en lot. Une ligne est un doublon si son e-mail ou son téléphone
 * existe déjà (en base ou plus haut dans le même lot).
 * @returns {Promise<{ created: object[], duplicates: object[], invalid: object[] }>}
 */
export async function createClientsBatch(companyId, items) {
  const list = Array.isArray(items) ? items : [];
  if (list.length > CLIENTS_BATCH_MAX) {
    throw httpError(
      413,
      `Import limité à ${CLIENTS_BATCH_MAX} clients par fichier (${list.length} reçus). Découpez le fichier.`,
    );
  }

  const existing = await listClients(companyId);
  const byEmail = new Map();
  const byPhone = new Map();
  for (const c of existing) {
    const e = emailKey(c.email);
    const p = phoneKey(c.telephone);
    if (e && !byEmail.has(e)) byEmail.set(e, c.nom);
    if (p && !byPhone.has(p)) byPhone.set(p, c.nom);
  }

  const toInsert = [];
  const duplicates = [];
  const invalid = [];
  list.forEach((item, index) => {
    const fields = normalizePayload(item);
    const ligne = index + 1;
    const reason = validateClientFields(fields);
    if (reason) {
      invalid.push({ ligne, nom: fields.nom, raison: reason });
      return;
    }
    const e = emailKey(fields.email);
    const p = phoneKey(fields.telephone);
    const dejaPar =
      (e && byEmail.has(e) && { champ: "e-mail", valeur: fields.email, nom: byEmail.get(e) }) ||
      (p && byPhone.has(p) && { champ: "téléphone", valeur: fields.telephone, nom: byPhone.get(p) }) ||
      null;
    if (dejaPar) {
      duplicates.push({
        ligne,
        nom: fields.nom,
        raison: `Même ${dejaPar.champ} (${dejaPar.valeur}) que « ${dejaPar.nom} »`,
      });
      return;
    }
    if (e) byEmail.set(e, fields.nom);
    if (p) byPhone.set(p, fields.nom);
    toInsert.push(fields);
  });

  const createdIds = [];
  if (toInsert.length) {
    await tx(async (db) => {
      for (const fields of toInsert) {
        const result = await db.run(
          `INSERT INTO clients (
            company_id, nom, adresse, telephone, email, entrepot_id, avatar_url, crm_extended_json
          ) VALUES (
            @companyId, @nom, @adresse, @telephone, @email, @entrepotId, @avatarUrl, @crmExtendedJson
          )`,
          clientParams(fields, { companyId }),
        );
        createdIds.push(Number(result.id));
      }
    });
  }

  const idSet = new Set(createdIds);
  const created = idSet.size
    ? (await listClients(companyId)).filter((c) => idSet.has(Number(c.id)))
    : [];
  return { created, duplicates, invalid };
}

export async function updateClient(id, companyId, payload) {
  const clientId = Number(id);
  const existing = await getClientById(clientId, companyId);
  if (!existing) throw httpError(404, "Client introuvable");

  const fields = normalizePayload(payload, existing);
  const invalid = validateClientFields(fields, {
    checkEmailFormat: emailKey(fields.email) !== emailKey(existing.email),
  });
  if (invalid) throw httpError(400, invalid);

  const duplicate = duplicateAmong(await listClients(companyId), fields, clientId);
  if (duplicate) throw httpError(409, duplicate);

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
     WHERE id = @id AND deleted_at IS NULL`,
    clientParams(fields, { id: clientId }),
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
     WHERE id = ?`,
    [clientId],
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

/** Entrepôts actifs de l'entreprise (Gestion produits → Entrepôts), pour la facturation / CRM. */
export async function listEntrepots(companyId, db = { many }) {
  const rows = await db.many(
    `SELECT id, name FROM product_warehouses
     WHERE company_id = ? AND deleted_at IS NULL AND status = 'Actif'
     ORDER BY lower(name) ASC, id ASC`,
    [Number(companyId)],
  );
  return rows.map((row) => ({ id: String(row.id), label: row.name }));
}
