import { many, one, run, tx } from "../db/client.js";
import {
  HOLDING,
  MOTHER,
  SUBSIDIARY,
} from "../constants/companyTypes.js";
import { COMPANY_ADMIN } from "../constants/roles.js";
import {
  formatMatricule,
  isReplaceableMatriculePrefix,
  maxMatriculeSequenceForPrefix,
  nextAvailableMatriculePrefix,
  normalizeMatriculePrefix,
  parseGeneratedMatricule,
  suggestMatriculePrefix,
} from "../utils/matricule.js";
import { synchroniserIdentiteQuitus } from "./quitusClient.js";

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
  if (type === MOTHER) {
    // Entreprise mère : Groupe = son nom ; colonne Filiale = rôle, pas le pays HQ.
    return { groupe: name, filiale: "Entreprise mère" };
  }
  if (type === SUBSIDIARY) {
    // Filiale : Groupe = mère / siège parent, Filiale = pays.
    return { groupe: parent || name, filiale: pays || name };
  }
  return { groupe: name, filiale: pays };
}

async function getCompanyOrg(db, companyId) {
  const row = await db.one(
    `SELECT c.id, c.name, c.company_type AS "companyType", c.parent_id AS "parentId",
            c.country AS "companyCountry", c.status,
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
    status: row.status || "active",
    groupe: labels.groupe,
    filiale: labels.filiale,
  };
}

function parseRawDocumentsMap(raw) {
  if (!raw) return {};
  let parsed = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  return parsed;
}

function parseSettingsDocuments(raw) {
  const parsed = parseRawDocumentsMap(raw);
  return Object.entries(parsed)
    .map(([key, value]) => {
      if (!value || typeof value !== "object") return null;
      const fileName = String(value.fileName || "").trim();
      if (!fileName) return null;
      return {
        key: String(value.key || key),
        label: String(value.label || key),
        fileName,
        mimeType: String(value.mimeType || ""),
        size: Number(value.size) || 0,
        uploadedAt: String(value.uploadedAt || ""),
        hasData: Boolean(value.dataUrl),
      };
    })
    .filter(Boolean);
}

/**
 * Fusionne les pièces KYC envoyées par le front avec celles déjà en base :
 * - conserve le `dataUrl` existant quand l'entrée n'a pas été ré-uploadée
 * - supprime les clés retirées par l'utilisateur
 * - borne la taille de chaque `dataUrl` pour protéger la base
 */
export function mergeSettingsDocuments(existingRaw, incoming) {
  if (incoming === undefined) {
    return typeof existingRaw === "string"
      ? existingRaw
      : existingRaw
        ? JSON.stringify(existingRaw)
        : null;
  }
  if (incoming === null) return JSON.stringify({});

  const existingMap = parseRawDocumentsMap(existingRaw);
  const entries = Array.isArray(incoming)
    ? incoming.map((item) => [item?.key, item])
    : typeof incoming === "object"
      ? Object.entries(incoming)
      : [];

  const out = {};
  for (const [rawKey, value] of entries) {
    if (!value || typeof value !== "object") continue;
    const key = String(value.key || rawKey || "").trim();
    const fileName = String(value.fileName || "").trim();
    if (!key || !fileName) continue;

    const prev = existingMap[key];
    const samePrevFile =
      prev && typeof prev === "object" && String(prev.fileName || "").trim() === fileName;
    const dataUrl = value.dataUrl
      ? String(value.dataUrl).slice(0, 3_500_000)
      : samePrevFile
        ? String(prev.dataUrl || "").slice(0, 3_500_000)
        : "";

    out[key] = {
      key,
      label: String(value.label || prev?.label || key).slice(0, 120),
      fileName: fileName.slice(0, 240),
      mimeType: String(value.mimeType || prev?.mimeType || "").slice(0, 80),
      size: Number(value.size ?? prev?.size) || 0,
      uploadedAt: String(
        value.uploadedAt || (samePrevFile ? prev?.uploadedAt : "") || new Date().toISOString(),
      ).slice(0, 40),
      dataUrl,
    };
  }

  return JSON.stringify(out);
}

export async function getCompanyKycDocument(companyId, docKey, db = sharedClient) {
  const row = await getSettingsRow(db, companyId);
  const map = parseRawDocumentsMap(row?.documentsJson);
  const doc = map[String(docKey || "").trim()];
  if (!doc || !doc.fileName || !doc.dataUrl) {
    const err = new Error("Document introuvable");
    err.status = 404;
    throw err;
  }
  return {
    key: String(doc.key || docKey),
    label: String(doc.label || docKey),
    fileName: String(doc.fileName),
    mimeType: String(doc.mimeType || "application/octet-stream"),
    size: Number(doc.size) || 0,
    url: String(doc.dataUrl),
  };
}

function getSettingsRow(db, companyId) {
  return db.one(
    `SELECT company_name AS "companyName", country, city, address, phone, email,
            company_phone AS "companyPhone", website, employee_count AS "employeeCount",
            employee_count_request AS "employeeCountRequest",
            employee_count_requested_at AS "employeeCountRequestedAt",
            tax_id AS "taxId", contact_role AS "contactRole", message,
            documents_json AS "documentsJson",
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

/**
 * Réécrit les matricules déjà attribués quand le préfixe change.
 * Le numéro de séquence est conservé : KP-00001 devient KPG-00001.
 * Un matricule qui n'a pas la forme PREFIXE-numero n'est pas touché.
 */
async function applyMatriculePrefixToEmployes(db, companyId, nextPrefix) {
  const prefix = normalizeMatriculePrefix(nextPrefix);
  const rows = await db.many(
    `SELECT id, matricule, form_data AS "formData"
     FROM employes
     WHERE company_id = ?`,
    [companyId],
  );

  const used = new Set(rows.map((row) => String(row.matricule || "").toUpperCase()));

  for (const row of rows) {
    const parsed = parseGeneratedMatricule(row.matricule);
    if (!parsed || parsed.prefix === prefix) continue;

    const next = formatMatricule(prefix, parsed.sequence);
    const nextKey = next.toUpperCase();
    const currentKey = String(row.matricule || "").toUpperCase();
    if (used.has(nextKey) && nextKey !== currentKey) continue;

    let storedForm = row.formData ?? null;
    if (typeof storedForm === "string" && storedForm) {
      try {
        const parsedForm = JSON.parse(storedForm);
        if (parsedForm?.professionnel && typeof parsedForm.professionnel === "object") {
          parsedForm.professionnel.matricule = next;
          storedForm = JSON.stringify(parsedForm);
        }
      } catch {
        // Fiche illisible : on ne réécrit que la colonne matricule.
      }
    }

    await db.run(
      `UPDATE employes
       SET matricule = ?, form_data = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND company_id = ?`,
      [next, storedForm, row.id, companyId],
    );
    await db.run(
      `UPDATE bulletins_paie
       SET matricule = ?, updated_at = CURRENT_TIMESTAMP
       WHERE employe_id = ? AND company_id = ?`,
      [next, row.id, companyId],
    );
    await rewriteContratMatricule(db, companyId, row.matricule, next);

    used.delete(currentKey);
    used.add(nextKey);
  }
}

async function rewriteContratMatricule(db, companyId, previous, next) {
  const rows = await db.many(
    `SELECT id, details FROM contrats
     WHERE company_id = ? AND deleted_at IS NULL`,
    [companyId],
  );
  const previousKey = String(previous || "").trim().toUpperCase();
  if (!previousKey) return;

  for (const row of rows) {
    let details = row.details;
    if (typeof details === "string" && details) {
      try {
        details = JSON.parse(details);
      } catch {
        continue;
      }
    }
    if (!details || typeof details !== "object") continue;
    if (String(details.immatriculation || "").trim().toUpperCase() !== previousKey) {
      continue;
    }
    details.immatriculation = next;
    await db.run(
      `UPDATE contrats SET details = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND company_id = ?`,
      [JSON.stringify(details), row.id, companyId],
    );
  }
}

async function listTakenMatriculePrefixes(db, excludeCompanyId = null) {
  const rows = await db.many(
    `SELECT s.company_id AS "companyId", s.matricule_prefix AS "matriculePrefix"
     FROM company_settings s
     JOIN companies c ON c.id = s.company_id
     WHERE c.deleted_at IS NULL`,
  );
  const taken = new Set();
  for (const row of rows) {
    if (excludeCompanyId != null && Number(row.companyId) === Number(excludeCompanyId)) {
      continue;
    }
    taken.add(normalizeMatriculePrefix(row.matriculePrefix));
  }
  return taken;
}

export async function allocateMatriculePrefix(
  db,
  { name, companyType, country, excludeCompanyId = null },
) {
  const suggested = suggestMatriculePrefix(name, { companyType, country });
  const taken = await listTakenMatriculePrefixes(db, excludeCompanyId);
  return nextAvailableMatriculePrefix(suggested, taken);
}

async function assertMatriculePrefixAvailable(db, companyId, prefix) {
  const clash = await db.one(
    `SELECT c.name
     FROM company_settings s
     JOIN companies c ON c.id = s.company_id
     WHERE UPPER(s.matricule_prefix) = ?
       AND s.company_id <> ?
       AND c.deleted_at IS NULL
     LIMIT 1`,
    [prefix, companyId],
  );
  if (!clash) return;
  const err = new Error(
    `Le préfixe ${prefix} est déjà utilisé par ${clash.name}`,
  );
  err.status = 409;
  throw err;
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

  const company = await db.one(
    `SELECT name, company_type AS "companyType", country
     FROM companies WHERE id = ?`,
    [companyId],
  );
  const companyName = company?.name || "Nouvelle entreprise";
  const matriculePrefix = await allocateMatriculePrefix(db, {
    name: companyName,
    companyType: company?.companyType,
    country: company?.country,
    excludeCompanyId: companyId,
  });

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
  status,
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
    status: status || "active",
  };
}

async function listDirectChildren(db, parentId, companyType) {
  return db.many(
    `SELECT c.id, c.name, c.company_type AS "companyType", c.country AS "companyCountry",
            c.status,
            COALESCE(NULLIF(TRIM(s.company_phone), ''), s.phone) AS phone,
            s.email, s.address, s.country AS "settingsCountry",
            s.company_name AS "settingsName"
     FROM companies c
     LEFT JOIN company_settings s ON s.company_id = c.id
     WHERE c.parent_id = ? AND c.company_type = ? AND c.deleted_at IS NULL
     ORDER BY c.name ASC`,
    [parentId, companyType],
  );
}

async function appendSubsidiaryRows(db, rows, filiales, parentName) {
  for (const f of filiales) {
    const country = String(f.settingsCountry || f.companyCountry || "").trim();
    const email = await resolveCompanyEmail(db, f.id, f.email || "");
    rows.push(
      toCoordRow({
        id: f.id,
        companyName: f.settingsName || f.name,
        companyType: SUBSIDIARY,
        parentCompanyName: parentName,
        country,
        phone: f.phone || "",
        email,
        address: f.address || "",
        status: f.status || "active",
      }),
    );
  }
}

/**
 * Lignes du tableau Coordonnées.
 * - Holding : siège + mères + filiales du groupe.
 * - Mère : elle-même + ses filiales pays.
 * - Filiale : parent (mère/siège) + soi.
 * - Autonome : uniquement sa propre ligne.
 */
async function listCoordonneesRows(db, companyId, current, viewer = null) {
  const currentOrg = await getCompanyOrg(db, companyId);
  const currentRow = toCoordRow({
    id: companyId,
    companyName: current.companyName,
    companyType: current.companyType,
    parentCompanyName: current.parentCompanyName,
    country: current.country,
    phone: current.companyPhone || current.phone,
    email: current.email,
    address: current.address,
    status: currentOrg?.status || "active",
  });

  // Filiale : parent + soi (visibilité structure groupe).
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
    const parentType =
      parentOrg?.companyType === MOTHER || parentOrg?.companyType === HOLDING
        ? parentOrg.companyType
        : MOTHER;
    const parentRow = toCoordRow({
      id: parentId,
      companyName:
        parentSettings?.companyName || parentOrg?.groupe || current.parentCompanyName,
      companyType: parentType,
      parentCompanyName: parentOrg?.parentCompanyName || "",
      country: String(
        parentSettings?.country || parentOrg?.country || "",
      ).trim(),
      phone: parentSettings?.companyPhone || parentSettings?.phone || "",
      email: parentEmail,
      address: parentSettings?.address || "",
      status: parentOrg?.status || "active",
    });
    return [parentRow, currentRow];
  }

  // Entreprise mère : soi + filiales rattachées (parent_id = mère).
  if (current.companyType === MOTHER) {
    const filiales = await listDirectChildren(db, companyId, SUBSIDIARY);
    const rows = [currentRow];
    await appendSubsidiaryRows(
      db,
      rows,
      filiales,
      current.companyName || current.groupe || "",
    );
    return rows;
  }

  // Siège : soi + mères + filiales (directes ou sous chaque mère).
  if (current.companyType !== HOLDING) {
    return [currentRow];
  }

  const groupeNom = current.companyName || current.groupe || "";
  const rows = [currentRow];
  const meres = await listDirectChildren(db, companyId, MOTHER);
  const filialesDirectes = await listDirectChildren(db, companyId, SUBSIDIARY);

  for (const m of meres) {
    const country = String(m.settingsCountry || m.companyCountry || "").trim();
    const email = await resolveCompanyEmail(db, m.id, m.email || "");
    const mereName = m.settingsName || m.name;
    rows.push(
      toCoordRow({
        id: m.id,
        companyName: mereName,
        companyType: MOTHER,
        parentCompanyName: groupeNom,
        country,
        phone: m.phone || "",
        email,
        address: m.address || "",
        status: m.status || "active",
      }),
    );
    const kids = await listDirectChildren(db, m.id, SUBSIDIARY);
    await appendSubsidiaryRows(db, rows, kids, mereName);
  }

  await appendSubsidiaryRows(db, rows, filialesDirectes, groupeNom);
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
    phone: row.phone || row.companyPhone || "",
    companyPhone: row.companyPhone || row.phone || "",
    website: row.website || "",
    employeeCount: row.employeeCount || "",
    employeeCountRequest: row.employeeCountRequest
      ? { value: row.employeeCountRequest, requestedAt: row.employeeCountRequestedAt || null }
      : null,
    taxId: row.taxId || "",
    contactRole: row.contactRole || "",
    message: row.message || "",
    documents: parseSettingsDocuments(row.documentsJson),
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
  const hasKey = (key) => Object.prototype.hasOwnProperty.call(payload || {}, key);

  if (hasKey("email")) {
    const candidateEmail = cleanText(payload.email, 120);
    if (candidateEmail && !EMAIL_PATTERN.test(candidateEmail)) {
      const err = new Error("L'adresse e-mail de l'entreprise est invalide");
      err.status = 400;
      throw err;
    }
  }

  await tx(async (db) => {
    const current = await ensureCompanySettings(db, companyId);
    // Le nom légal n'est modifiable que par le super-admin plateforme.
    const prefix = normalizeMatriculePrefix(
      payload.matriculePrefix || current?.matriculePrefix,
    );
    await assertMatriculePrefixAvailable(db, companyId, prefix);

    // Le pays, une fois défini, ne change plus (aligné sur le siège / Quitus).
    const country =
      String(current?.country || "").trim() ||
      (hasKey("country") ? cleanText(payload.country, 120) : "");
    const city = hasKey("city")
      ? cleanText(payload.city, 120)
      : String(current?.city || "").trim();
    const address = hasKey("address")
      ? cleanText(payload.address, 255)
      : String(current?.address || "").trim();

    const prevCompanyPhone = String(current?.companyPhone || "").trim();
    const prevPhone = String(current?.phone || "").trim();
    const companyPhone = hasKey("companyPhone")
      ? cleanText(payload.companyPhone, 60)
      : hasKey("phone") && (!prevCompanyPhone || prevCompanyPhone === prevPhone)
        ? cleanText(payload.phone, 60)
        : prevCompanyPhone;
    const phone = hasKey("phone")
      ? cleanText(payload.phone, 60)
      : hasKey("companyPhone") && (!prevPhone || prevPhone === prevCompanyPhone)
        ? companyPhone
        : prevPhone;

    const email = hasKey("email")
      ? cleanText(payload.email, 120).toLowerCase()
      : String(current?.email || "").trim().toLowerCase();
    const website = hasKey("website")
      ? cleanText(payload.website, 200)
      : String(current?.website || "").trim();
    // L'effectif déclaré ne change que par une demande validée par l'équipe GIE.
    const employeeCount = String(current?.employeeCount || "").trim();
    const taxId = hasKey("taxId")
      ? cleanText(payload.taxId, 80)
      : String(current?.taxId || "").trim();
    const contactRole = hasKey("contactRole")
      ? cleanText(payload.contactRole, 120)
      : String(current?.contactRole || "").trim();
    const message = hasKey("message")
      ? cleanText(payload.message, 2000)
      : String(current?.message || "").trim();
    const logoUrl = hasKey("logoUrl")
      ? payload.logoUrl === null || payload.logoUrl === ""
        ? null
        : String(payload.logoUrl || "").trim() || null
      : current?.logoUrl || null;
    const documentsJson = mergeSettingsDocuments(
      current?.documentsJson,
      payload?.documents,
    );

    await db.run(
      `
      UPDATE company_settings
      SET country = ?, city = ?, address = ?, phone = ?, company_phone = ?,
          email = ?, website = ?, employee_count = ?, tax_id = ?,
          contact_role = ?, message = ?, documents_json = ?,
          matricule_prefix = ?, logo_url = ?, updated_at = CURRENT_TIMESTAMP
      WHERE company_id = ? OR (company_id IS NULL AND id = ?)
    `,
      [
        country,
        city,
        address,
        phone,
        companyPhone,
        email,
        website,
        employeeCount,
        taxId,
        contactRole,
        message,
        documentsJson,
        prefix,
        logoUrl,
        companyId,
        companyId,
      ],
    );

    if (hasKey("country") && country) {
      await db.run(
        `UPDATE companies
         SET country = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [country || null, companyId],
      );
    }

    await applyMatriculePrefixToEmployes(db, companyId, prefix);
    await syncNextSequence(db, companyId, prefix);
  });

  // Synchroniser téléphone / e-mail vers Quitus si l'entreprise est liée.
  try {
    const lien = await one(
      "SELECT quitus_societe_id FROM companies WHERE id = ?",
      [companyId],
    );
    if (lien?.quitus_societe_id) {
      await synchroniserIdentiteQuitus({
        gieCompanyId: String(companyId),
        companyPhone: hasKey("phone") ? cleanText(payload.phone, 40) || undefined : undefined,
        companyEmail: hasKey("email")
          ? cleanText(payload.email, 120).toLowerCase() || undefined
          : undefined,
      });
    }
  } catch (err) {
    console.warn(
      `[quitus] sync identité (profil) ignorée pour entreprise #${companyId} :`,
      err?.message || err,
    );
  }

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
    await assertMatriculePrefixAvailable(db, companyId, prefix);
    await db.run(
      `
      UPDATE company_settings
      SET matricule_prefix = ?, updated_at = CURRENT_TIMESTAMP
      WHERE company_id = ? OR (company_id IS NULL AND id = ?)
    `,
      [prefix, companyId, companyId],
    );

    await applyMatriculePrefixToEmployes(db, companyId, prefix);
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
    await db.one("SELECT id FROM employes WHERE matricule = ?", [matricule])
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

/**
 * Aligne les préfixes encore génériques (KP, KPG, KPBJ…) sur la règle
 * marque + siège / mère / pays, puis réécrit les matricules déjà attribués.
 * Un préfixe personnalisé et unique est conservé.
 */
export async function alignEntityMatriculePrefixes() {
  const rows = await many(
    `SELECT c.id, c.name, c.company_type AS "companyType",
            COALESCE(NULLIF(TRIM(c.country), ''), NULLIF(TRIM(s.country), ''), '') AS country,
            s.matricule_prefix AS "matriculePrefix"
     FROM companies c
     JOIN company_settings s ON s.company_id = c.id
     WHERE c.deleted_at IS NULL
     ORDER BY c.id ASC`,
  );

  const counts = new Map();
  for (const row of rows) {
    const prefix = normalizeMatriculePrefix(row.matriculePrefix);
    counts.set(prefix, (counts.get(prefix) || 0) + 1);
  }

  const kept = new Set();
  const pending = [];
  for (const row of rows) {
    const current = normalizeMatriculePrefix(row.matriculePrefix);
    const duplicated = (counts.get(current) || 0) > 1;
    const replaceable = duplicated || isReplaceableMatriculePrefix(current, row.name);
    if (!replaceable) {
      kept.add(current);
      continue;
    }
    pending.push(row);
  }

  let updated = 0;
  for (const row of pending) {
    const suggested = suggestMatriculePrefix(row.name, {
      companyType: row.companyType,
      country: row.country,
    });
    const next = nextAvailableMatriculePrefix(suggested, kept);
    kept.add(next);
    const current = normalizeMatriculePrefix(row.matriculePrefix);
    if (next === current) continue;

    await tx(async (db) => {
      await db.run(
        `UPDATE company_settings
         SET matricule_prefix = ?, updated_at = CURRENT_TIMESTAMP
         WHERE company_id = ?`,
        [next, row.id],
      );
      await applyMatriculePrefixToEmployes(db, row.id, next);
      await syncNextSequence(db, row.id, next);
    });
    updated += 1;
  }

  return updated;
}

export { suggestMatriculePrefix, formatMatricule, normalizeMatriculePrefix };
