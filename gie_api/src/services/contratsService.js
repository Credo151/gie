import { many, one, run } from "../db/client.js";
import {
  contratEstClos,
  createFichiers,
  deplacerFichierContrat,
  dossierPourContrat,
  mapFichierRow,
} from "./documentsService.js";
import { getEmployeById, listEmployes } from "./employesService.js";
import { listClients } from "./clientsService.js";
import { listFournisseurs } from "./fournisseursService.js";
import { getCompanyQuitusLink, getCompanyRecord } from "./companiesService.js";
import { getResumeGieTiers } from "./quitusClient.js";
import { sanitizeFileName } from "../utils/fileUpload.js";
import { countryToIso2, nomPays } from "../utils/countryNames.js";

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

function aujourdhui() {
  const now = new Date();
  const mois = String(now.getMonth() + 1).padStart(2, "0");
  const jour = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${mois}-${jour}`;
}

function libellePays(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const iso = countryToIso2(raw);
  if (!iso) return raw.slice(0, 80);
  const label = nomPays(iso);
  return label === "Sans pays" ? raw.slice(0, 80) : label;
}

function natureContrat(value) {
  const raw = String(value || "").toUpperCase();
  if (raw.includes("CDD")) return "CDD";
  if (raw.includes("CDI")) return "CDI";
  return "";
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
    pays: libellePays(payload.pays ?? existing.pays ?? ""),
    details: cleanDetails(type, payload.details ?? existing.details),
  };
}

async function assertEmployeDisponible(companyId, fields, exceptId) {
  if (fields.type !== "Employé") return;
  const partieId = String(fields.details?.partieId || "");
  const nom = fields.societe.trim();
  const rows = await many(
    `SELECT id, societe, details, statut FROM contrats
     WHERE company_id = ? AND type = 'Employé' AND deleted_at IS NULL
       AND statut NOT IN ('Expiré', 'Résilié')`,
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
  }], "administrations");
  return {
    fichierId: archived?.id || null,
    fichierNom: archived?.nom || nom,
  };
}

function isUniqueError(err) {
  const message = String(err?.message || "");
  return message.includes("UNIQUE") || err?.code === "23505";
}

async function completerPays(companyId, fields) {
  if (fields.pays) return fields;
  const company = await getCompanyRecord(companyId);
  fields.pays = libellePays(company?.country);
  return fields;
}

async function completerDepuisEmploye(companyId, fields) {
  if (fields.type !== "Employé") return fields;
  const partieId = Number(fields.details?.partieId);
  if (!Number.isInteger(partieId) || partieId <= 0) return fields;
  const employe = await getEmployeById(partieId, companyId);
  if (!employe) throw httpError(400, "Employé introuvable");
  const personnel = employe.formData?.personnel || {};
  const professionnel = employe.formData?.professionnel || {};
  const financier = employe.formData?.financier || {};
  const nom = [personnel.prenoms, personnel.nom].filter(Boolean).join(" ").trim()
    || String(employe.fullName || "").trim();
  if (!fields.societe && nom) fields.societe = nom;
  if (!fields.montant && (financier.salaireBase === 0 || financier.salaireBase)) {
    fields.montant = Number(financier.salaireBase) || 0;
  }
  if (!fields.signeLe && professionnel.dateEmbauche) {
    fields.signeLe = String(professionnel.dateEmbauche).slice(0, 10);
  }
  if (!fields.responsable && professionnel.superieur) {
    fields.responsable = String(professionnel.superieur).trim();
  }
  const details = { ...fields.details };
  if (!details.nature) {
    details.nature = natureContrat(professionnel.typeContrat || employe.contrat) || "CDI";
  }
  if (!details.fonction) details.fonction = professionnel.poste || employe.poste || "";
  if (!details.immatriculation) details.immatriculation = professionnel.matricule || employe.matricule || "";
  if (!details.adresse) details.adresse = personnel.adresse || "";
  if (!details.lieu) details.lieu = personnel.villeResidence || personnel.ville || "";
  details.partieId = String(employe.id);
  details.partieSource = "employe";
  fields.details = cleanDetails("Employé", details);
  if (fields.details.nature === "CDD" && !fields.expireLe) {
    const fin = String(professionnel.dateFinContrat || "").slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(fin)) fields.expireLe = fin;
  }
  return fields;
}

function assertContratValide(fields) {
  if (!fields.societe) throw httpError(400, "Le nom de la partie est requis");
  if (!fields.pays) throw httpError(400, "Le pays applicable est requis");
  if (fields.type === "Employé" && fields.details?.nature === "CDD" && !fields.expireLe) {
    throw httpError(400, "La date de fin du CDD est requise");
  }
}

async function expirerContratsEchus(companyId) {
  const today = aujourdhui();
  const rows = await many(
    `SELECT id FROM contrats
     WHERE company_id = ? AND deleted_at IS NULL
       AND statut IN ('Actif', 'Inactif')
       AND expire_le IS NOT NULL AND expire_le <> ''
       AND expire_le < ?`,
    [companyId, today],
  );
  for (const row of rows) {
    await run(
      `UPDATE contrats
       SET statut = 'Expiré', updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
      [row.id, companyId],
    );
    const contrat = await lireContrat(row.id, companyId);
    if (contrat?.fichierId) {
      await deplacerFichierContrat(companyId, contrat.fichierId, contrat);
    }
  }
}

async function lireContrat(id, companyId) {
  const row = await one(
    `SELECT * FROM contrats
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [Number(id), companyId],
  );
  return mapContratRow(row);
}

export async function listContrats(companyId) {
  await expirerContratsEchus(companyId);
  const rows = await many(
    `SELECT * FROM contrats
     WHERE company_id = ? AND deleted_at IS NULL
     ORDER BY id DESC`,
    [companyId],
  );
  return rows.map(mapContratRow);
}

export async function getContratById(id, companyId) {
  await expirerContratsEchus(companyId);
  return lireContrat(id, companyId);
}

export async function createContrat(companyId, payload = {}) {
  const fields = normalizePayload(payload);
  await completerDepuisEmploye(companyId, fields);
  await completerPays(companyId, fields);
  assertContratValide(fields);
  if (!fields.reference) fields.reference = await nextReference(companyId);
  if (fields.expireLe && fields.expireLe < aujourdhui() && fields.statut === "Actif") {
    fields.statut = "Expiré";
  }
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
  await completerDepuisEmploye(companyId, fields);
  await completerPays(companyId, fields);
  assertContratValide(fields);
  if (!fields.reference) throw httpError(400, "La référence est requise");
  if (fields.expireLe && fields.expireLe < aujourdhui() && (fields.statut === "Actif" || fields.statut === "Inactif")) {
    fields.statut = "Expiré";
  }
  const avantClos = contratEstClos(existing.statut);
  const apresClos = contratEstClos(fields.statut);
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

function partieEmploye(employe) {
  const personnel = employe.formData?.personnel || {};
  const professionnel = employe.formData?.professionnel || {};
  const financier = employe.formData?.financier || {};
  const nom = [personnel.prenoms, personnel.nom].filter(Boolean).join(" ").trim()
    || String(employe.fullName || "").trim();
  const nature = natureContrat(professionnel.typeContrat || employe.contrat);
  const fin = String(professionnel.dateFinContrat || "").slice(0, 10);
  return {
    id: employe.id,
    source: "employe",
    nom,
    hint: [professionnel.matricule || employe.matricule, professionnel.poste || employe.poste]
      .filter(Boolean)
      .join(" · "),
    patch: {
      societe: nom,
      montant: financier.salaireBase === 0 || financier.salaireBase ? String(financier.salaireBase) : "",
      devise: String(financier.devise || "").trim(),
      signeLe: String(professionnel.dateEmbauche || "").slice(0, 10),
      expireLe: nature === "CDD" && /^\d{4}-\d{2}-\d{2}$/.test(fin) ? fin : "",
      responsable: professionnel.superieur || "",
      details: {
        nature,
        fonction: professionnel.poste || employe.poste || "",
        lieu: personnel.villeResidence || personnel.ville || "",
        immatriculation: professionnel.matricule || employe.matricule || "",
        adresse: personnel.adresse || "",
        partieId: String(employe.id),
        partieSource: "employe",
      },
    },
  };
}

function partieClient(client) {
  const billing = client.crmExtended?.billing || {};
  const other = client.crmExtended?.other || {};
  const nom = String(billing.entreprise || client.nom || "").trim();
  const adresse = String(client.adresse || "").trim()
    || [billing.address, billing.city, billing.region].filter(Boolean).join(", ");
  return {
    id: client.id,
    source: "client",
    nom,
    hint: [other.nif || billing.taxId, client.email].filter(Boolean).join(" · "),
    patch: {
      societe: nom,
      devise: String(other.devise || "").trim(),
      pays: libellePays(billing.country) || libellePays(billing.countryIso2),
      details: {
        immatriculation: String(other.nif || billing.taxId || "").trim(),
        adresse,
        partieId: String(client.id),
        partieSource: "client",
      },
    },
  };
}

async function fournisseursConnus(companyId) {
  const vus = new Map();
  const ajouter = (id, nom, hint, source) => {
    const label = String(nom || "").trim();
    if (!label) return;
    const key = label.toLowerCase();
    if (vus.has(key)) return;
    vus.set(key, {
      id,
      source,
      nom: label,
      hint: hint || "",
      patch: {
        societe: label,
        details: {
          partieId: String(id),
          partieSource: source,
        },
      },
    });
  };

  try {
    const registre = await listFournisseurs(companyId);
    for (const row of registre) {
      ajouter(row.id, row.nom, row.email || row.telephone || "", "gie");
    }
  } catch {
    /* Le registre GIE reste optionnel si la table n'est pas encore disponible. */
  }

  try {
    const lien = await getCompanyQuitusLink(companyId);
    if (lien?.societeId) {
      const resume = await getResumeGieTiers(lien.societeId);
      const lignes = Array.isArray(resume?.fournisseurs) ? resume.fournisseurs : [];
      for (const ligne of lignes) {
        ajouter(ligne.code || ligne.id || ligne.nom, ligne.nom || ligne.code, ligne.code || "", "quitus");
      }
    }
  } catch {
    /* Le nom du fournisseur reste saisissable si Quitus est indisponible. */
  }

  const precedents = await many(
    `SELECT societe, details FROM contrats
     WHERE company_id = ? AND type = 'Fournisseur' AND deleted_at IS NULL
     ORDER BY id DESC`,
    [companyId],
  );
  for (const row of precedents) {
    const details = readDetails(row.details);
    ajouter(details.partieId || row.societe, row.societe, "", details.partieSource || "fournisseur");
  }
  return [...vus.values()];
}

export async function listContratParties(companyId, type, keepPartieId = "") {
  if (type === "Employé") {
    const [employes, contrats] = await Promise.all([
      listEmployes(companyId),
      listContrats(companyId),
    ]);
    const keep = String(keepPartieId || "");
    const pris = new Set();
    for (const contrat of contrats) {
      if (contrat.type !== "Employé" || contratEstClos(contrat.statut)) continue;
      const id = String(contrat.details?.partieId || "");
      if (id && id !== keep) pris.add(id);
    }
    const rows = employes.map(partieEmploye).filter((row) => row.nom && !pris.has(String(row.id)));
    return {
      rows,
      emptyMessage: employes.length && !rows.length
        ? "Tous les employés ont déjà un contrat en cours."
        : "Aucun employé enregistré.",
    };
  }
  if (type === "Fournisseur") {
    const rows = await fournisseursConnus(companyId);
    return {
      rows,
      emptyMessage: "Aucun fournisseur connu. Saisissez le nom du fournisseur.",
    };
  }
  const clients = await listClients(companyId);
  return {
    rows: clients.map(partieClient).filter((row) => row.nom),
    emptyMessage: "Aucun client enregistré.",
  };
}
