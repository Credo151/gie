import { many, one, run, tx } from "../db/client.js";
import {
  formatMatricule,
  maxMatriculeSequenceForPrefix,
  normalizeMatriculePrefix,
  suggestMatriculePrefix,
} from "../utils/matricule.js";

/*
 * Les fonctions qui acceptent `db` peuvent s'exécuter dans la transaction de
 * l'appelant (client issu de `tx()`) ; par défaut, client partagé.
 */
const sharedClient = { many, one, run };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cleanText(value, maxLength) {
  return String(value || "").trim().slice(0, maxLength);
}

function getSettingsRow(db, companyId) {
  return db.one(
    `SELECT company_name AS "companyName", country, city, address, phone, email,
            logo_url AS "logoUrl",
            matricule_prefix AS "matriculePrefix",
            matricule_next_seq AS "matriculeNextSeq", company_id AS "companyId"
     FROM company_settings
     WHERE company_id = ? OR (company_id IS NULL AND id = ?)
     LIMIT 1`,
    [companyId, companyId],
  );
}

async function listEmployeMatricules(db, companyId) {
  const rows = await db.many("SELECT matricule FROM employes WHERE company_id = ?", [
    companyId,
  ]);
  return rows.map((r) => r.matricule);
}

async function syncNextSequence(db, companyId, prefix) {
  const normalized = normalizeMatriculePrefix(prefix);
  const matricules = await listEmployeMatricules(db, companyId);
  const maxExisting = maxMatriculeSequenceForPrefix(matricules, normalized);
  const row = await getSettingsRow(db, companyId);
  const next = Math.max(row?.matriculeNextSeq || 1, maxExisting + 1);

  await db.run(
    `UPDATE company_settings SET matricule_next_seq = ?, updated_at = CURRENT_TIMESTAMP
     WHERE company_id = ? OR (company_id IS NULL AND id = ?)`,
    [next, companyId, companyId],
  );

  return next;
}

export async function ensureCompanySettings(db = sharedClient, companyId = 1) {
  const existing = await getSettingsRow(db, companyId);
  if (existing) return existing;

  const company = await db.one("SELECT name FROM companies WHERE id = ?", [companyId]);
  const companyName = company?.name || "Nouvelle entreprise";
  const matriculePrefix = suggestMatriculePrefix(companyName);

  await db.run(
    `
    INSERT INTO company_settings (
      company_id, company_name, country, city, address, matricule_prefix, matricule_next_seq
    ) VALUES (?, ?, '', '', '', ?, 1)
  `,
    [companyId, companyName, matriculePrefix],
  );

  await syncNextSequence(db, companyId, matriculePrefix);
  return getSettingsRow(db, companyId);
}

export async function getCompanySettings(companyId = 1, db = sharedClient) {
  const row = await ensureCompanySettings(db, companyId);
  const prefix = normalizeMatriculePrefix(row.matriculePrefix);

  return {
    companyId: row.companyId ?? companyId,
    companyName: row.companyName,
    country: row.country || "",
    city: row.city || "",
    address: row.address || "",
    phone: row.phone || "",
    email: row.email || "",
    logoUrl: row.logoUrl || null,
    matriculePrefix: prefix,
    nextMatriculePreview: formatMatricule(prefix, row.matriculeNextSeq),
  };
}

export async function updateCompanyProfile(companyId, payload) {
  const name = String(payload.companyName || "").trim();
  if (!name) {
    const err = new Error("Le nom de l'entreprise est requis");
    err.status = 400;
    throw err;
  }

  const logoUrl =
    payload.logoUrl === null || payload.logoUrl === ""
      ? null
      : String(payload.logoUrl || "").trim() || null;

  const email = cleanText(payload.email, 120);
  if (email && !EMAIL_PATTERN.test(email)) {
    const err = new Error("L'adresse e-mail de l'entreprise est invalide");
    err.status = 400;
    throw err;
  }

  await tx(async (db) => {
    const current = await ensureCompanySettings(db, companyId);
    const prefix = normalizeMatriculePrefix(
      payload.matriculePrefix || current?.matriculePrefix,
    );

    await db.run(
      `
      UPDATE company_settings
      SET company_name = ?, country = ?, city = ?, address = ?, phone = ?, email = ?,
          matricule_prefix = ?, logo_url = ?, updated_at = CURRENT_TIMESTAMP
      WHERE company_id = ? OR (company_id IS NULL AND id = ?)
    `,
      [
        name,
        String(payload.country || "").trim(),
        String(payload.city || "").trim(),
        String(payload.address || "").trim(),
        cleanText(payload.phone, 40),
        email,
        prefix,
        logoUrl,
        companyId,
        companyId,
      ],
    );

    await db.run(
      `UPDATE companies SET name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [name, companyId],
    );

    await syncNextSequence(db, companyId, prefix);
  });

  return getCompanySettings(companyId);
}

export async function updateCompanySettings(companyId, { companyName, matriculePrefix }) {
  const name = String(companyName || "").trim();
  if (!name) {
    const err = new Error("Le nom de l'entreprise est requis");
    err.status = 400;
    throw err;
  }

  const prefix = normalizeMatriculePrefix(matriculePrefix);
  if (!prefix) {
    const err = new Error("Le préfixe matricule est requis");
    err.status = 400;
    throw err;
  }

  await tx(async (db) => {
    await ensureCompanySettings(db, companyId);
    await db.run(
      `
      UPDATE company_settings
      SET company_name = ?, matricule_prefix = ?, updated_at = CURRENT_TIMESTAMP
      WHERE company_id = ? OR (company_id IS NULL AND id = ?)
    `,
      [name, prefix, companyId, companyId],
    );

    await syncNextSequence(db, companyId, prefix);
  });

  return getCompanySettings(companyId);
}

/**
 * Réserve le prochain matricule (incrémente le compteur).
 * @param db client de la transaction appelante (issu de `tx()`)
 */
export async function reserveNextMatricule(db, companyId = 1) {
  const row = await ensureCompanySettings(db, companyId);

  const prefix = normalizeMatriculePrefix(row.matriculePrefix);
  let seq = row.matriculeNextSeq || 1;
  let matricule = formatMatricule(prefix, seq);

  while (
    await db.one("SELECT id FROM employes WHERE matricule = ? AND company_id = ?", [
      matricule,
      companyId,
    ])
  ) {
    seq += 1;
    matricule = formatMatricule(prefix, seq);
  }

  await db.run(
    `UPDATE company_settings SET matricule_next_seq = ?, updated_at = CURRENT_TIMESTAMP
     WHERE company_id = ? OR (company_id IS NULL AND id = ?)`,
    [seq + 1, companyId, companyId],
  );

  return matricule;
}

export { suggestMatriculePrefix, formatMatricule, normalizeMatriculePrefix };
