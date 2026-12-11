import { many, one, run, tx } from "../db/client.js";
import {
  HOLDING,
  SUBSIDIARY,
} from "../constants/companyTypes.js";
import { COMPANY_ADMIN } from "../constants/roles.js";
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

/** Libellés org GIE (indépendants de Quitus). */
function resolveOrgLabels({ companyType, companyName, parentName, country }) {
  const type = companyType || "standalone";
  const name = String(companyName || "").trim();
  const parent = String(parentName || "").trim();
  const pays = String(country || "").trim();

  if (type === HOLDING) {
    // Siège : Groupe = nom du siège, Filiale = « Siège » (pas un pays).
    return { groupe: name, filiale: "Siège" };
  }
  if (type === SUBSIDIARY) {
    // Filiale : Groupe = siège parent, Filiale = pays.
    return { groupe: parent || name, filiale: pays || name };
  }
  return { groupe: name, filiale: pays };
}

async function getCompanyOrg(db, companyId) {
  const row = await db.one(
    `SELECT c.id, c.name, c.company_type AS "companyType", c.parent_id AS "parentId",
            c.country AS "companyCountry",
            p.name AS "parentName"
     FROM companies c
     LEFT JOIN companies p ON p.id = c.parent_id
     WHERE c.id = ? AND c.deleted_at IS NULL`,
    [companyId],
  );
  if (!row) return null;
  const country = String(row.companyCountry || "").trim();
  const labels = resolveOrgLabels({
    companyType: row.companyType,
    companyName: row.name,
    parentName: row.parentName,
    country,
  });
  return {
    companyType: row.companyType || "standalone",
    parentId: row.parentId ?? null,
    parentCompanyName: row.parentName || "",
    country,
    groupe: labels.groupe,
    filiale: labels.filiale,
  };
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

async function resolveCompanyEmail(db, companyId, settingsEmail) {
  let email = String(settingsEmail || "")
    .trim()
    .toLowerCase();
  if (email) return email;
  const admin = await db.one(
    `SELECT email FROM users
     WHERE company_id = ? AND role = ? AND (status = 'active' OR status IS NULL)
     ORDER BY id ASC LIMIT 1`,
    [companyId, COMPANY_ADMIN],
  );
  email = String(admin?.email || "")
    .trim()
    .toLowerCase();
  // Persiste le contact admin si la fiche entreprise n'avait pas d'e-mail.
  if (email && companyId != null) {
    try {
      await db.run(
        `UPDATE company_settings
         SET email = ?, updated_at = CURRENT_TIMESTAMP
         WHERE (company_id = ? OR (company_id IS NULL AND id = ?))
           AND (email IS NULL OR TRIM(email) = '')`,
        [email, companyId, companyId],
      );
    } catch {
      /* ignore */
    }
  }
  return email;
}

function toCoordRow({
  id,
  companyName,
  companyType,
  parentCompanyName,
  country,
  phone,
  email,
  address,
}) {
  const labels = resolveOrgLabels({
    companyType,
    companyName,
    parentName: parentCompanyName,
    country,
  });
  return {
    id,
    nom: companyName || "",
    groupe: labels.groupe,
    filiale: labels.filiale,
    phone: phone || "",
    email: email || "",
    address: address || "",
    companyType: companyType || "standalone",
    country: country || "",
  };
}

/**
 * Lignes du tableau Coordonnées.
 * - Admin siège (holding) : siège + toutes les filiales du groupe.
 * - Admin filiale : siège parent + sa propre ligne.
 * - Autonome : uniquement sa propre ligne.
 */
async function listCoordonneesRows(db, companyId, current, viewer = null) {
  const currentRow = toCoordRow({
    id: companyId,
    companyName: current.companyName,
    companyType: current.companyType,
    parentCompanyName: current.parentCompanyName,
    country: current.country,
    phone: current.phone,
    email: current.email,
    address: current.address,
  });

  // Filiale : toujours siège + soi (visibilité structure groupe).
  if (current.companyType === SUBSIDIARY) {
    const parentId = Number(current.parentId);
    if (!Number.isFinite(parentId) || parentId <= 0) return [currentRow];

    const parentSettings = await getSettingsRow(db, parentId);
    const parentOrg = await getCompanyOrg(db, parentId);
    const parentEmail = await resolveCompanyEmail(
      db,
      parentId,
      parentSettings?.email || "",
    );
    const parentRow = toCoordRow({
      id: parentId,
      companyName:
        parentSettings?.companyName || parentOrg?.groupe || current.parentCompanyName,
      companyType: HOLDING,
      parentCompanyName: "",
      country: String(
        parentSettings?.country || parentOrg?.country || "",
      ).trim(),
      phone: parentSettings?.phone || "",
      email: parentEmail,
      address: parentSettings?.address || "",
    });
    return [parentRow, currentRow];
  }

  // Siège : soi + toutes les filiales GIE du groupe.
  if (current.companyType !== HOLDING) {
    return [currentRow];
  }

  const filiales = await db.many(
    `SELECT c.id, c.name, c.company_type AS "companyType", c.country AS "companyCountry",
            s.phone, s.email, s.address, s.country AS "settingsCountry"
     FROM companies c
     LEFT JOIN company_settings s ON s.company_id = c.id
     WHERE c.parent_id = ? AND c.company_type = ? AND c.deleted_at IS NULL
     ORDER BY c.name ASC`,
    [companyId, SUBSIDIARY],
  );

  const groupeNom = current.companyName || current.groupe || "";
  const rows = [currentRow];
  for (const f of filiales) {
    const country = String(f.settingsCountry || f.companyCountry || "").trim();
    const email = await resolveCompanyEmail(db, f.id, f.email || "");
    rows.push(
      toCoordRow({
        id: f.id,
        companyName: f.name,
        companyType: SUBSIDIARY,
        parentCompanyName: groupeNom,
        country,
        phone: f.phone || "",
        email,
        address: f.address || "",
      }),
    );
  }
  return rows;
}

/**
 * @param {number} companyId
 * @param {object} [db]
 * @param {{ viewer?: { companyId?: number|string, companyType?: string } }} [options]
 */
export async function getCompanySettings(
  companyId = 1,
  db = sharedClient,
  options = {},
) {
  const row = await ensureCompanySettings(db, companyId);
  const prefix = normalizeMatriculePrefix(row.matriculePrefix);
  const org = await getCompanyOrg(db, companyId);
  const country = row.country || org?.country || "";
  const labels = resolveOrgLabels({
    companyType: org?.companyType,
    companyName: row.companyName || org?.groupe,
    parentName: org?.parentCompanyName,
    country,
  });

  const email = await resolveCompanyEmail(db, companyId, row.email || "");

  const base = {
    companyId: row.companyId ?? companyId,
    companyName: row.companyName,
    companyType: org?.companyType || "standalone",
    parentId: org?.parentId ?? null,
    parentCompanyName: org?.parentCompanyName || "",
    groupe: labels.groupe,
    filiale: labels.filiale,
    country,
    city: row.city || "",
    address: row.address || "",
    phone: row.phone || "",
    email,
    logoUrl: row.logoUrl || null,
    matriculePrefix: prefix,
    nextMatriculePreview: formatMatricule(prefix, row.matriculeNextSeq),
  };

  base.coordonnees = await listCoordonneesRows(
    db,
    companyId,
    base,
    options.viewer || null,
  );
  return base;
}

export async function updateCompanyProfile(companyId, payload, options = {}) {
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
    // Le nom légal n'est modifiable que par le super-admin plateforme.
    const prefix = normalizeMatriculePrefix(
      payload.matriculePrefix || current?.matriculePrefix,
    );

    await db.run(
      `
      UPDATE company_settings
      SET country = ?, city = ?, address = ?, phone = ?, email = ?,
          matricule_prefix = ?, logo_url = ?, updated_at = CURRENT_TIMESTAMP
      WHERE company_id = ? OR (company_id IS NULL AND id = ?)
    `,
      [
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

    await syncNextSequence(db, companyId, prefix);
  });

  return getCompanySettings(companyId, undefined, options);
}

export async function updateCompanySettings(companyId, { matriculePrefix }) {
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
      SET matricule_prefix = ?, updated_at = CURRENT_TIMESTAMP
      WHERE company_id = ? OR (company_id IS NULL AND id = ?)
    `,
      [prefix, companyId, companyId],
    );

    await syncNextSequence(db, companyId, prefix);
  });

  return getCompanySettings(companyId);
}

/** Sync le nom affiché dans company_settings (appelé uniquement côté admin plateforme). */
export async function syncCompanySettingsName(db, companyId, name) {
  await ensureCompanySettings(db, companyId);
  await db.run(
    `UPDATE company_settings
     SET company_name = ?, updated_at = CURRENT_TIMESTAMP
     WHERE company_id = ? OR (company_id IS NULL AND id = ?)`,
    [name, companyId, companyId],
  );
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
