import { many, one, run } from "../db/client.js";
import { createFacture, parseFactureIsoDate } from "./facturesService.js";
import { isModuleEnabled } from "./companiesService.js";

const PERIODES = new Set(["Mensuel", "Trimestriel", "Annuel"]);
const STATUTS = new Set(["Actif", "Suspendu", "Résilié"]);
const INTERVALLE_ABONNEMENTS_MS = 15 * 60 * 1000;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function todayIso() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function shiftDateIso(iso, periodicite) {
  const base = parseFactureIsoDate(iso) || todayIso();
  const [y, m, d] = base.split("-").map(Number);
  const deltaMonths =
    periodicite === "Annuel" ? 12 : periodicite === "Trimestriel" ? 3 : 1;
  const targetMonthIndex = m - 1 + deltaMonths;
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const targetMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const day = Math.min(d, lastDay);
  return `${String(targetYear).padStart(4, "0")}-${String(targetMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseAmount(s) {
  if (typeof s === "number") return Number.isFinite(s) ? s : 0;
  const t = String(s ?? "").replace(/\s/g, "").replace(/,/g, ".");
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : 0;
}

function mapRow(row) {
  if (!row) return null;
  const statut = row.statut || "Actif";
  const prochaineEcheance = row.prochaine_echeance || "";
  const echeanceDue = Boolean(
    statut === "Actif" && prochaineEcheance && prochaineEcheance <= todayIso(),
  );
  return {
    id: row.id,
    client: row.client || "",
    clientId: row.client_id ?? null,
    libelle: row.libelle || "",
    montant: row.montant || "0",
    montantValeur: Number(row.montant_valeur || 0),
    tva: row.tva || "18",
    devise: row.devise || "",
    periodicite: row.periodicite || "Mensuel",
    dateDebut: row.date_debut || "",
    prochaineEcheance,
    echeanceDue,
    statut,
    derniereFactureId: row.derniere_facture_id ?? null,
    derniereEmission: row.derniere_emission || null,
    facturesEmises: Number(row.factures_emises || 0),
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

function normalize(payload = {}, existing = {}) {
  const libelle = String(payload.libelle ?? existing.libelle ?? "").trim();
  const client = String(payload.client ?? payload.clientName ?? existing.client ?? "").trim();
  const montantRaw = String(payload.montant ?? existing.montant ?? "").trim();
  const montantValeur = parseAmount(payload.montantValeur ?? montantRaw);
  const tva = String(payload.tva ?? existing.tva ?? "18").trim() || "18";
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
  const rawDebut = String(payload.dateDebut ?? existing.dateDebut ?? "").trim();
  const dateDebut = rawDebut ? parseFactureIsoDate(rawDebut) : "";
  if (rawDebut && !dateDebut) {
    throw httpError(400, "Date de début invalide (attendu : AAAA-MM-JJ ou JJ-MM-AAAA).");
  }
  const rawProchaine = String(
    payload.prochaineEcheance ?? existing.prochaineEcheance ?? dateDebut,
  ).trim();
  const prochaineEcheance = rawProchaine ? parseFactureIsoDate(rawProchaine) : dateDebut;
  if (rawProchaine && !prochaineEcheance) {
    throw httpError(400, "Prochaine échéance invalide (attendu : AAAA-MM-JJ ou JJ-MM-AAAA).");
  }
  const clientIdRaw = payload.clientId ?? existing.clientId;
  const clientId = clientIdRaw == null || clientIdRaw === "" ? null : Number(clientIdRaw);
  return {
    libelle,
    client,
    montant: montantRaw || String(montantValeur),
    montantValeur,
    tva,
    devise: String(payload.devise ?? existing.devise ?? "").trim() || null,
    periodicite,
    statut,
    dateDebut,
    prochaineEcheance: prochaineEcheance || dateDebut,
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
      company_id, client, client_id, libelle, montant, montant_valeur, tva, devise,
      periodicite, date_debut, prochaine_echeance, statut
    ) VALUES (
      @companyId, @client, @clientId, @libelle, @montant, @montantValeur, @tva, @devise,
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
      tva = @tva,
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

/** Émet la facture correspondant à l'échéance courante d'un abonnement actif et décale la prochaine échéance. */
export async function emettreFactureAbonnement(companyId, id, { dateEmissionIso = todayIso() } = {}) {
  const item = await getAbonnementById(id, companyId);
  if (!item) throw httpError(404, "Abonnement introuvable");
  if (item.statut !== "Actif") {
    throw httpError(400, "Seul un abonnement actif peut émettre une facture.");
  }

  const echeanceRef = item.prochaineEcheance || item.dateDebut || dateEmissionIso;
  const facture = await createFacture(companyId, {
    nom: item.libelle,
    client: item.client,
    clientId: item.clientId,
    devise: item.devise || undefined,
    statut: "En attente",
    dateIso: dateEmissionIso,
    abonnementId: item.id,
    description: `Abonnement ${item.periodicite.toLowerCase()} — ${item.libelle} (échéance ${echeanceRef})`,
    lignes: [
      {
        nom: item.libelle,
        quantite: "1",
        prixUnitaire: String(item.montantValeur),
        tva: item.tva || "18",
      },
    ],
  });

  const nextEcheance = shiftDateIso(echeanceRef, item.periodicite);
  await run(
    `UPDATE abonnements SET
       prochaine_echeance = ?,
       derniere_facture_id = ?,
       derniere_emission = ?,
       factures_emises = COALESCE(factures_emises, 0) + 1,
       updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [nextEcheance, facture.id, dateEmissionIso, item.id, companyId],
  );

  return {
    abonnement: await getAbonnementById(item.id, companyId),
    facture,
  };
}

/** Génère automatiquement les factures de tous les abonnements actifs arrivés à échéance. */
export async function genererFacturesAbonnementsEchus({
  companyId = null,
  asOfIso = todayIso(),
} = {}) {
  const params = [];
  let sql = `
    SELECT a.*
    FROM abonnements a
    JOIN companies c ON c.id = a.company_id
    WHERE a.deleted_at IS NULL
      AND a.statut = 'Actif'
      AND a.prochaine_echeance IS NOT NULL
      AND a.prochaine_echeance <> ''
      AND a.prochaine_echeance <= ?
      AND c.deleted_at IS NULL
      AND c.status = 'active'
  `;
  params.push(asOfIso);
  if (companyId != null) {
    sql += ` AND a.company_id = ?`;
    params.push(Number(companyId));
  }
  sql += ` ORDER BY a.prochaine_echeance ASC, a.id ASC`;

  const dueRows = await many(sql, params);
  const emises = [];
  const erreurs = [];

  for (const row of dueRows) {
    try {
      if (companyId == null && !(await isModuleEnabled(row.company_id, "factures"))) {
        continue;
      }
      const res = await emettreFactureAbonnement(row.company_id, row.id, {
        dateEmissionIso: asOfIso,
      });
      emises.push(res);
    } catch (err) {
      erreurs.push({ abonnementId: row.id, companyId: row.company_id, message: err.message });
    }
  }

  return {
    emisesCount: emises.length,
    factures: emises.map((item) => item.facture),
    abonnements: emises.map((item) => item.abonnement),
    erreurs,
  };
}

let abonnementsEnCours = false;

/** Planifie l'émission automatique des abonnements échus au démarrage puis toutes les 15 minutes. */
export function demarrerFacturationAbonnements() {
  const executer = () => {
    if (abonnementsEnCours) return;
    abonnementsEnCours = true;
    genererFacturesAbonnementsEchus()
      .catch((err) => {
        console.warn(`[abonnements] génération automatique impossible : ${err.message}`);
      })
      .finally(() => {
        abonnementsEnCours = false;
      });
  };
  executer();
  const minuteur = setInterval(executer, INTERVALLE_ABONNEMENTS_MS);
  minuteur.unref();
  return minuteur;
}
