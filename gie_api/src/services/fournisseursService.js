import { many, one, run } from "../db/client.js";
import { crmScope } from "./crmRegistry.js";

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function emailKey(email) {
  return String(email || "").trim().toLowerCase();
}

function phoneKey(telephone) {
  const digits = String(telephone || "").replace(/\D/g, "");
  return digits.length >= 8 ? digits.slice(-8) : "";
}

export function mapFournisseurRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    nom: row.nom || "",
    adresse: row.adresse || "",
    ville: row.ville || "",
    pays: row.pays || "",
    telephone: row.telephone || "",
    email: row.email || "",
    nif: row.nif || "",
    notes: row.notes || "",
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

function normalizePayload(payload = {}, existing = {}) {
  return {
    nom: String(payload.nom ?? existing.nom ?? "").trim(),
    adresse: String(payload.adresse ?? existing.adresse ?? "").trim(),
    ville: String(payload.ville ?? existing.ville ?? "").trim(),
    pays: String(payload.pays ?? existing.pays ?? "").trim(),
    telephone: String(payload.telephone ?? existing.telephone ?? "").trim(),
    email: String(payload.email ?? existing.email ?? "").trim(),
    nif: String(payload.nif ?? existing.nif ?? "").trim(),
    notes: String(payload.notes ?? existing.notes ?? "").trim(),
  };
}

function validate(fields) {
  if (!fields.nom) return "Le nom du fournisseur est requis";
  if (!fields.email && !fields.telephone) {
    return "Un e-mail ou un téléphone est requis";
  }
  if (fields.email && !EMAIL_RE.test(fields.email)) {
    return `Adresse e-mail invalide : ${fields.email}`;
  }
  return null;
}

function duplicateAmong(existing, fields, excludeId = null) {
  const email = emailKey(fields.email);
  const phone = phoneKey(fields.telephone);
  for (const row of existing) {
    if (excludeId != null && Number(row.id) === Number(excludeId)) continue;
    if (email && emailKey(row.email) === email) {
      return `Un fournisseur avec cet e-mail existe déjà : « ${row.nom} »`;
    }
    if (phone && phoneKey(row.telephone) === phone) {
      return `Un fournisseur avec ce téléphone existe déjà : « ${row.nom} »`;
    }
  }
  return null;
}

export async function listFournisseurs(companyId) {
  const scope = await crmScope(companyId);
  const rows = await many(
    `SELECT * FROM fournisseurs
     WHERE company_id IN (${scope.clause}) AND deleted_at IS NULL
     ORDER BY lower(nom) ASC, id ASC`,
    scope.params,
  );
  return rows.map(mapFournisseurRow);
}

export async function getFournisseurById(id, companyId) {
  const scope = await crmScope(companyId);
  const row = await one(
    `SELECT * FROM fournisseurs
     WHERE id = ? AND company_id IN (${scope.clause}) AND deleted_at IS NULL`,
    [Number(id), ...scope.params],
  );
  return mapFournisseurRow(row);
}

export async function createFournisseur(companyId, payload) {
  const fields = normalizePayload(payload);
  const invalid = validate(fields);
  if (invalid) throw httpError(400, invalid);
  const duplicate = duplicateAmong(await listFournisseurs(companyId), fields);
  if (duplicate) throw httpError(409, duplicate);

  const { id } = await run(
    `INSERT INTO fournisseurs (
      company_id, nom, adresse, ville, pays, telephone, email, nif, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      companyId,
      fields.nom,
      fields.adresse || null,
      fields.ville || null,
      fields.pays || null,
      fields.telephone || null,
      fields.email || null,
      fields.nif || null,
      fields.notes || null,
    ],
  );
  return getFournisseurById(id, companyId);
}

export async function updateFournisseur(id, companyId, payload) {
  const existing = await getFournisseurById(id, companyId);
  if (!existing) throw httpError(404, "Fournisseur introuvable");
  const fields = normalizePayload(payload, existing);
  const invalid = validate(fields);
  if (invalid) throw httpError(400, invalid);
  const duplicate = duplicateAmong(await listFournisseurs(companyId), fields, existing.id);
  if (duplicate) throw httpError(409, duplicate);

  await run(
    `UPDATE fournisseurs SET
      nom = ?, adresse = ?, ville = ?, pays = ?, telephone = ?, email = ?, nif = ?, notes = ?,
      updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND deleted_at IS NULL`,
    [
      fields.nom,
      fields.adresse || null,
      fields.ville || null,
      fields.pays || null,
      fields.telephone || null,
      fields.email || null,
      fields.nif || null,
      fields.notes || null,
      existing.id,
    ],
  );
  return getFournisseurById(existing.id, companyId);
}

export async function deleteFournisseur(id, companyId) {
  const existing = await getFournisseurById(id, companyId);
  if (!existing) throw httpError(404, "Fournisseur introuvable");
  await run(
    `UPDATE fournisseurs
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [existing.id],
  );
  return { id: existing.id, deleted: true };
}
