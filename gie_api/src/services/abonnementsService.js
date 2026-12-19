import { many, one, run } from "../db/client.js";

const PERIODES = new Set(["Mensuel", "Trimestriel", "Annuel"]);
const STATUTS = new Set(["Actif", "Suspendu", "Résilié"]);

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function parseAmount(s) {
  if (typeof s === "number") return Number.isFinite(s) ? s : 0;
  const t = String(s ?? "").replace(/\s/g, "").replace(/,/g, ".");
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : 0;
}

function mapRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    client: row.client || "",
    clientId: row.client_id ?? null,
    libelle: row.libelle || "",
    montant: row.montant || "0",
    montantValeur: Number(row.montant_valeur || 0),
    devise: row.devise || "",
    periodicite: row.periodicite || "Mensuel",
    dateDebut: row.date_debut || "",
    prochaineEcheance: row.prochaine_echeance || "",
    statut: row.statut || "Actif",
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

function normalize(payload = {}, existing = {}) {
  const libelle = String(payload.libelle ?? existing.libelle ?? "").trim();
  const client = String(payload.client ?? payload.clientName ?? existing.client ?? "").trim();
  const montantRaw = String(payload.montant ?? existing.montant ?? "").trim();
  const montantValeur = parseAmount(payload.montantValeur ?? montantRaw);
  const periodicite = PERIODES.has(payload.periodicite)
    ? payload.periodicite
    : PERIODES.has(existing.periodicite)
      ? existing.periodicite
      : "Mensuel";
  const statut = STATUTS.has(payload.statut)
    ? payload.statut
    : STATUTS.has(existing.statut)
      ? existing.statut
      : "Actif";
  const dateDebut = String(payload.dateDebut ?? existing.dateDebut ?? "").trim();
  const prochaine = String(
    payload.prochaineEcheance ?? existing.prochaineEcheance ?? dateDebut,
  ).trim();
  const clientIdRaw = payload.clientId ?? existing.clientId;
  const clientId = clientIdRaw == null || clientIdRaw === "" ? null : Number(clientIdRaw);
  return {
    libelle,
    client,
    montant: montantRaw || String(montantValeur),
    montantValeur,
    devise: String(payload.devise ?? existing.devise ?? "").trim() || null,
    periodicite,
    statut,
    dateDebut,
    prochaineEcheance: prochaine || dateDebut,
    clientId: Number.isFinite(clientId) ? clientId : null,
  };
}

function assertFields(fields) {
  if (!fields.client) throw httpError(400, "Indiquez le client.");
  if (!fields.libelle) throw httpError(400, "Indiquez l'intitulé de l'abonnement.");
  if (fields.montantValeur <= 0) throw httpError(400, "Le montant doit être supérieur à zéro.");
  if (!fields.dateDebut) throw httpError(400, "Indiquez la date de début.");
}

export async function listAbonnements(companyId) {
  const rows = await many(
    `SELECT * FROM abonnements
     WHERE company_id = ? AND deleted_at IS NULL
     ORDER BY created_at DESC, id DESC`,
    [companyId],
  );
  return rows.map(mapRow);
}

export async function getAbonnementById(id, companyId) {
  const row = await one(
    `SELECT * FROM abonnements
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [Number(id), companyId],
  );
  return mapRow(row);
}

export async function createAbonnement(companyId, payload) {
  const fields = normalize(payload);
  assertFields(fields);
  const { id } = await run(
    `INSERT INTO abonnements (
      company_id, client, client_id, libelle, montant, montant_valeur, devise,
      periodicite, date_debut, prochaine_echeance, statut
    ) VALUES (
      @companyId, @client, @clientId, @libelle, @montant, @montantValeur, @devise,
      @periodicite, @dateDebut, @prochaineEcheance, @statut
    )`,
    { companyId, ...fields },
  );
  return getAbonnementById(id, companyId);
}

export async function updateAbonnement(id, companyId, payload) {
  const existing = await getAbonnementById(id, companyId);
  if (!existing) throw httpError(404, "Abonnement introuvable");
  const fields = normalize(payload, existing);
  assertFields(fields);
  await run(
    `UPDATE abonnements SET
      client = @client,
      client_id = @clientId,
      libelle = @libelle,
      montant = @montant,
      montant_valeur = @montantValeur,
      devise = @devise,
      periodicite = @periodicite,
      date_debut = @dateDebut,
      prochaine_echeance = @prochaineEcheance,
      statut = @statut,
      updated_at = CURRENT_TIMESTAMP
     WHERE id = @id AND company_id = @companyId AND deleted_at IS NULL`,
    { id: existing.id, companyId, ...fields },
  );
  return getAbonnementById(existing.id, companyId);
}

export async function deleteAbonnement(id, companyId) {
  const existing = await getAbonnementById(id, companyId);
  if (!existing) throw httpError(404, "Abonnement introuvable");
  await run(
    `UPDATE abonnements
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [existing.id, companyId],
  );
  return { id: existing.id, deleted: true };
}
