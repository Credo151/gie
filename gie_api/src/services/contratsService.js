import { many, one, run } from "../db/client.js";
import {
  contratEstClos,
  createFichiers,
  deplacerFichierContrat,
  dossierPourContrat,
  mapFichierRow,
} from "./documentsService.js";
import { sanitizeFileName } from "../utils/fileUpload.js";

const TYPES = new Set(["Client", "Fournisseur", "Employé"]);
const STATUTS = new Set(["Actif", "Inactif", "Expiré", "Résilié"]);
const LIEN_PARTIE = ["partieId", "partieSource"];
const DETAIL_KEYS = {
  Employé: ["nature", "fonction", "lieu", "tempsTravail", "periodicite", "essai", "immatriculation", "adresse", ...LIEN_PARTIE],
  Fournisseur: ["formeJuridique", "immatriculation", "adresse", "objet", "livraison", "paiement", "garanties", ...LIEN_PARTIE],
  Client: ["immatriculation", "adresse", "perimetre", "tarification", "delaiReglement", "propriete", ...LIEN_PARTIE],
};

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function readDetails(value) {
  if (!value) return {};
  if (typeof value === "object") return value;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function mapContratRow(row) {
  if (!row) return null;
  const type = TYPES.has(row.type) ? row.type : "Client";
  return {
    id: row.id,
    reference: row.reference || "",
    type,
    societe: row.societe || "",
    montant: Number(row.montant) || 0,
    devise: row.devise || "FCFA",
    signeLe: row.signe_le || "",
    expireLe: row.expire_le || "",
    responsable: row.responsable || "",
    statut: STATUTS.has(row.statut) ? row.statut : "Actif",
    notes: row.notes || "",
    pays: row.pays || "",
    fichierId: row.fichier_id || null,
    fichierNom: row.fichier_nom || "",
    details: cleanDetails(type, readDetails(row.details)),
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

function cleanDetails(type, raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const details = {};
  for (const key of DETAIL_KEYS[type] || []) {
    const value = String(source[key] ?? "").trim().slice(0, 500);
    if (value) details[key] = value;
  }
  return details;
}

function parseDate(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const fr = raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!fr) return null;
  return `${fr[3]}-${fr[2].padStart(2, "0")}-${fr[1].padStart(2, "0")}`;
}

function parseMontant(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const raw = String(value ?? "")
    .replace(/\s/g, "")
    .replace(/fcfa/gi, "")
    .replace(/\./g, "")
    .replace(",", ".");
  const amount = Number(raw);
  return Number.isFinite(amount) ? amount : 0;
}

export function statutNormalise(value, fallback = "Actif") {
  const raw = String(value ?? fallback).trim();
  return STATUTS.has(raw) ? raw : "Actif";
}

function normalizePayload(payload = {}, existing = {}) {
  const typeRaw = String(payload.type ?? existing.type ?? "Client").trim();
  const type = TYPES.has(typeRaw) ? typeRaw : "Client";
  return {
    reference: String(payload.reference ?? existing.reference ?? "").trim(),
    type,
    societe: String(payload.societe ?? existing.societe ?? "").trim(),
    montant: parseMontant(payload.montant ?? existing.montant ?? 0),
    devise: String(payload.devise ?? existing.devise ?? "FCFA").trim() || "FCFA",
    signeLe: parseDate(payload.signeLe ?? existing.signeLe ?? ""),
    expireLe: parseDate(payload.expireLe ?? existing.expireLe ?? ""),
    responsable: String(payload.responsable ?? existing.responsable ?? "").trim(),
    statut: statutNormalise(payload.statut ?? existing.statut, "Actif"),
    notes: String(payload.notes ?? existing.notes ?? "").trim().slice(0, 2000),
    pays: String(payload.pays ?? existing.pays ?? "").trim().slice(0, 80),
    details: cleanDetails(type, payload.details ?? existing.details),
  };
}

async function assertEmployeDisponible(companyId, fields, exceptId) {
  if (fields.type !== "Employé") return;
  const partieId = String(fields.details?.partieId || "");
  const nom = fields.societe.trim();
  const rows = await many(
    `SELECT id, societe, details FROM contrats
     WHERE company_id = ? AND type = 'Employé' AND deleted_at IS NULL`,
    [companyId],
  );
  for (const row of rows) {
    if (exceptId && Number(row.id) === Number(exceptId)) continue;
    const details = readDetails(row.details);
    const memeFiche = partieId && String(details.partieId || "") === partieId;
    const memeNom = !partieId && String(row.societe || "").trim() === nom;
    if (memeFiche || memeNom) {
      throw httpError(409, "Cet employé a déjà un contrat");
    }
  }
}

async function nextReference(companyId) {
  const year = new Date().getFullYear();
  const prefix = `CT-${year}-`;
  const row = await one(
    `SELECT reference FROM contrats
     WHERE company_id = ? AND reference LIKE ?
     ORDER BY reference DESC LIMIT 1`,
    [companyId, `${prefix}%`],
  );
  const last = row ? Number(String(row.reference).slice(prefix.length)) : 0;
  const next = Number.isFinite(last) ? last + 1 : 1;
  return `${prefix}${String(next).padStart(3, "0")}`;
}

function contratPdfName(reference, societe, original) {
  const originalName = sanitizeFileName(original) || "contrat.pdf";
  const prefix = [reference, societe]
    .map((part) => String(part || "").trim())
    .filter(Boolean)
    .join(" — ");
  let name = prefix ? `${prefix} — ${originalName}` : originalName;
  if (!name.toLowerCase().endsWith(".pdf")) name = `${name}.pdf`;
  if (name.length > 150) name = `${name.slice(0, 146).trimEnd()}.pdf`;
  return sanitizeFileName(name) || "contrat.pdf";
}

async function storeContratPdf(companyId, fields, fichier) {
  if (!fichier || typeof fichier !== "object") return null;
  const dataUrl = String(fichier.dataUrl || fichier.url || "").trim();
  if (!dataUrl) return null;
  const nom = contratPdfName(fields.reference, fields.societe, fichier.nom);
  const cible = await dossierPourContrat(companyId, {
    type: fields.type,
    partieId: fields.details?.partieId,
    statut: fields.statut,
  });
  const [archived] = await createFichiers(companyId, cible.id, [{
    nom,
    mimeType: "application/pdf",
    dataUrl,
  }]);
  return {
    fichierId: archived?.id || null,
    fichierNom: archived?.nom || nom,
  };
}

function isUniqueError(err) {
  const message = String(err?.message || "");
  return message.includes("UNIQUE") || err?.code === "23505";
}

export async function listContrats(companyId) {
  const rows = await many(
    `SELECT * FROM contrats
     WHERE company_id = ? AND deleted_at IS NULL
     ORDER BY id DESC`,
    [companyId],
  );
  return rows.map(mapContratRow);
}

export async function getContratById(id, companyId) {
  const row = await one(
    `SELECT * FROM contrats
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [Number(id), companyId],
  );
  return mapContratRow(row);
}

export async function createContrat(companyId, payload = {}) {
  const fields = normalizePayload(payload);
  if (!fields.societe) throw httpError(400, "Le nom de la partie est requis");
  if (!fields.pays) throw httpError(400, "Le pays applicable est requis");
  if (!fields.reference) fields.reference = await nextReference(companyId);
  await assertEmployeDisponible(companyId, fields);
  const storedFile = await storeContratPdf(companyId, fields, payload.fichier);

  try {
    const { id } = await run(
      `INSERT INTO contrats (
        company_id, reference, type, societe, montant, devise,
        signe_le, expire_le, responsable, statut, notes, pays, details,
        fichier_id, fichier_nom
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        fields.reference,
        fields.type,
        fields.societe,
        fields.montant,
        fields.devise,
        fields.signeLe,
        fields.expireLe,
        fields.responsable || null,
        fields.statut,
        fields.notes || null,
        fields.pays,
        JSON.stringify(fields.details),
        storedFile?.fichierId || null,
        storedFile?.fichierNom || null,
      ],
    );
    return getContratById(id, companyId);
  } catch (err) {
    if (isUniqueError(err)) {
      throw httpError(409, `La référence ${fields.reference} existe déjà`);
    }
    throw err;
  }
}

export async function updateContrat(id, companyId, payload = {}) {
  const contratId = Number(id);
  const existing = await getContratById(contratId, companyId);
  if (!existing) throw httpError(404, "Contrat introuvable");

  const fields = normalizePayload(payload, existing);
  const avantClos = contratEstClos(existing.statut);
  const apresClos = contratEstClos(fields.statut);
  if (!fields.societe) throw httpError(400, "Le nom de la partie est requis");
  if (!fields.pays) throw httpError(400, "Le pays applicable est requis");
  if (!fields.reference) throw httpError(400, "La référence est requise");
  await assertEmployeDisponible(companyId, fields, contratId);

  let fichierId = existing.fichierId || null;
  let fichierNom = existing.fichierNom || null;
  if (payload.retirerFichier && existing.fichierId && avantClos !== apresClos) {
    await deplacerFichierContrat(companyId, existing.fichierId, fields, { clos: apresClos });
  }
  if (payload.retirerFichier) {
    fichierId = null;
    fichierNom = null;
  }
  const storedFile = await storeContratPdf(companyId, fields, payload.fichier);
  if (storedFile) {
    fichierId = storedFile.fichierId;
    fichierNom = storedFile.fichierNom;
  }

  try {
    await run(
      `UPDATE contrats SET
        reference = ?, type = ?, societe = ?, montant = ?, devise = ?,
        signe_le = ?, expire_le = ?, responsable = ?, statut = ?, notes = ?,
        pays = ?, details = ?, fichier_id = ?, fichier_nom = ?,
        updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
      [
        fields.reference,
        fields.type,
        fields.societe,
        fields.montant,
        fields.devise,
        fields.signeLe,
        fields.expireLe,
        fields.responsable || null,
        fields.statut,
        fields.notes || null,
        fields.pays,
        JSON.stringify(fields.details),
        fichierId,
        fichierNom,
        contratId,
        companyId,
      ],
    );
  } catch (err) {
    if (isUniqueError(err)) {
      throw httpError(409, `La référence ${fields.reference} existe déjà`);
    }
    throw err;
  }
  const saved = await getContratById(contratId, companyId);
  if (saved?.fichierId && (storedFile || avantClos !== apresClos)) {
    await deplacerFichierContrat(companyId, saved.fichierId, saved);
  }
  return saved;
}

export async function getContratFichier(id, companyId) {
  const contrat = await getContratById(id, companyId);
  if (!contrat) throw httpError(404, "Contrat introuvable");
  if (!contrat.fichierId) throw httpError(404, "Aucun fichier pour ce contrat");
  const row = await one(
    `SELECT * FROM document_fichiers WHERE id = ? AND company_id = ?`,
    [Number(contrat.fichierId), companyId],
  );
  if (!row) throw httpError(404, "Fichier introuvable dans les documents");
  return mapFichierRow(row);
}

export async function deleteContrat(id, companyId) {
  const contratId = Number(id);
  const existing = await getContratById(contratId, companyId);
  if (!existing) throw httpError(404, "Contrat introuvable");
  if (existing.fichierId) {
    await deplacerFichierContrat(companyId, existing.fichierId, existing, { clos: true });
  }
  await run(
    `UPDATE contrats SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [contratId, companyId],
  );
  return { id: contratId, deleted: true };
}
