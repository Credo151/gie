import { many, one, run, tx } from "../db/client.js";
import { HOLDING, SUBSIDIARY } from "../constants/companyTypes.js";
import { computeTotals, parseAmount } from "./facturesService.js";
import { getCompanySettings } from "./companySettingsService.js";
import { logActivity } from "./activityService.js";
import {
  currencyForCountry,
  detectCurrency,
  normalizeCurrency,
  parseDecimal,
  roundAmount,
} from "../utils/currency.js";
import {
  MAX_FILES_PER_UPLOAD,
  safeStoredUrl,
  sanitizeFileName,
  validateDocumentSource,
} from "../utils/fileUpload.js";

export const PERIOD_TYPES = ["mois", "trimestre", "annee"];

/** Factures émises qui ne génèrent pas de TVA (non émises ou annulées). */
const EXCLUDED_STATUSES = ["Brouillon", "Refusée"];

const MAX_IMPORT_ROWS = 2000;

const MONTHS_FR = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

function httpError(status, message, extra = {}) {
  const err = new Error(message);
  err.status = status;
  Object.assign(err, extra);
  return err;
}

/** « 08-12-2025 », « 08/12/2025 » ou « 2025-12-08 » → « 2025-12-08 » ; null si invalide. */
export function toIsoDate(raw) {
  const s = String(raw || "").trim();
  let y;
  let m;
  let d;
  let match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) {
    [, y, m, d] = match;
  } else {
    match = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (!match) return null;
    [, d, m, y] = match;
  }
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

function lastDayOfMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function resolvePeriod(query, availableYears) {
  const now = new Date();
  const type = PERIOD_TYPES.includes(query.periode) ? query.periode : "annee";
  const defaultYear = availableYears[0] ?? now.getFullYear();
  const year = clampInt(query.annee, 2000, 2100, defaultYear);
  const isCurrentYear = year === now.getFullYear();
  const pad = (n) => String(n).padStart(2, "0");

  if (type === "mois") {
    const month = clampInt(query.mois, 1, 12, isCurrentYear ? now.getMonth() + 1 : 12);
    return {
      type,
      year,
      month,
      start: `${year}-${pad(month)}-01`,
      end: `${year}-${pad(month)}-${lastDayOfMonth(year, month)}`,
      label: `${MONTHS_FR[month - 1]} ${year}`,
    };
  }
  if (type === "trimestre") {
    const quarter = clampInt(
      query.trimestre,
      1,
      4,
      isCurrentYear ? Math.floor(now.getMonth() / 3) + 1 : 4,
    );
    const firstMonth = (quarter - 1) * 3 + 1;
    const lastMonth = firstMonth + 2;
    return {
      type,
      year,
      quarter,
      start: `${year}-${pad(firstMonth)}-01`,
      end: `${year}-${pad(lastMonth)}-${lastDayOfMonth(year, lastMonth)}`,
      label: `T${quarter} ${year}`,
    };
  }
  return {
    type,
    year,
    start: `${year}-01-01`,
    end: `${year}-12-31`,
    label: `Année ${year}`,
  };
}

async function getActiveCompany(companyId) {
  const row = await one("SELECT * FROM companies WHERE id = ? AND deleted_at IS NULL", [
    Number(companyId),
  ]);
  if (!row) throw httpError(404, "Entreprise introuvable");
  return row;
}

/** Devise par défaut d'une entité : celle de son pays (fiche ou paramètres). */
async function defaultCurrency(row) {
  const fromCompany = currencyForCountry(row.country);
  if (fromCompany) return fromCompany;
  const settings = await getCompanySettings(row.id);
  return currencyForCountry(settings?.country) || "XOF";
}

export async function toEntity(row, role) {
  return {
    id: row.id,
    name: row.name,
    country: row.country || null,
    role,
    currency: await defaultCurrency(row),
  };
}

/** Entité seule, ou siège + filiales pour la vue consolidée. */
async function resolveScope(company, consolidatedRequested) {
  if (company.company_type !== HOLDING) {
    const role = company.company_type === SUBSIDIARY ? "filiale" : "entreprise";
    return {
      consolidated: false,
      canConsolidate: false,
      entities: [await toEntity(company, role)],
    };
  }
  const subsidiaries = await many(
    `SELECT * FROM companies
     WHERE parent_id = ? AND company_type = 'subsidiary' AND deleted_at IS NULL
     ORDER BY name ASC`,
    [company.id],
  );
  const canConsolidate = subsidiaries.length > 0;
  const consolidated = canConsolidate && consolidatedRequested;
  const entities = [await toEntity(company, "siege")];
  if (consolidated) {
    for (const sub of subsidiaries) entities.push(await toEntity(sub, "filiale"));
  }
  return { consolidated, canConsolidate, entities };
}

/** Entité cible d'une écriture : l'entreprise elle-même ou une de ses filiales. */
async function resolveTargetEntity(company, targetId) {
  if (targetId == null || targetId === "" || Number(targetId) === company.id) return company;
  const row = await one(
    `SELECT * FROM companies
     WHERE id = ? AND parent_id = ? AND company_type = 'subsidiary' AND deleted_at IS NULL`,
    [Number(targetId), company.id],
  );
  if (!row) throw httpError(400, "Entité cible invalide : choisissez le siège ou une de ses filiales");
  return row;
}

function placeholders(list) {
  return list.map(() => "?").join(", ");
}

export async function listEmittedInvoices(entities) {
  const byId = new Map(entities.map((e) => [e.id, e]));
  const ids = [...byId.keys()];
  const rows = await many(
    `SELECT * FROM factures
     WHERE company_id IN (${placeholders(ids)}) AND deleted_at IS NULL
       AND statut NOT IN (${placeholders(EXCLUDED_STATUSES)})
     ORDER BY id`,
    [...ids, ...EXCLUDED_STATUSES],
  );

  const linesByInvoice = new Map();
  const lines = await many(
    `SELECT facture_id, quantite, prix_unitaire, tva FROM facture_lignes
     WHERE company_id IN (${placeholders(ids)})
     ORDER BY facture_id, sort_order, id`,
    ids,
  );
  lines.forEach((line) => {
    const list = linesByInvoice.get(line.facture_id) || [];
    list.push({ quantite: line.quantite, prixUnitaire: line.prix_unitaire, tva: line.tva });
    linesByInvoice.set(line.facture_id, list);
  });

  return rows.map((row) => {
    const entity = byId.get(row.company_id);
    const lines = linesByInvoice.get(row.id) || [];
    const totals = lines.length ? computeTotals(lines, row.rabais_fcfa) : null;
    const storedTtc = Number(row.montant_ttc || 0);
    const storedTva = Number(row.montant_tva || 0);
    return {
      id: row.id,
      entityId: entity.id,
      entityName: entity.name,
      date: row.date_iso || toIsoDate(row.date),
      tiers: row.client || "",
      numero: row.facture || "",
      statut: row.statut,
      montant: roundAmount(
        totals
          ? totals.montantTTC
          : storedTtc > 0
            ? storedTtc
            : parseAmount(row.total),
      ),
      // Sans lignes, la TVA ne peut pas être calculée : exclue des totaux.
      tva: totals ? roundAmount(storedTva > 0 ? storedTva : totals.montantTVA) : null,
      devise:
        normalizeCurrency(row.devise) || detectCurrency(row.total) || entity.currency,
    };
  });
}

export async function listReceivedInvoices(entities) {
  const byId = new Map(entities.map((e) => [e.id, e]));
  const ids = [...byId.keys()];
  const rows = await many(
    `SELECT id, company_id, date, emetteur, numero, montant_ttc, montant_tva, devise, source,
            fichier_nom, fichier_url IS NOT NULL AND fichier_url <> '' AS has_file
     FROM factures_recues
     WHERE company_id IN (${placeholders(ids)}) AND deleted_at IS NULL
     ORDER BY id`,
    ids,
  );
  return rows.map((row) => ({
      id: row.id,
      entityId: row.company_id,
      entityName: byId.get(row.company_id).name,
      date: row.date,
      tiers: row.emetteur,
      numero: row.numero,
      montant: roundAmount(row.montant_ttc),
      tva: roundAmount(row.montant_tva),
      devise: row.devise,
      source: row.source,
      hasFile: Boolean(row.has_file),
      fileName: row.has_file ? row.fichier_nom || "facture.pdf" : null,
    }));
}

/** { XOF: 1200, EUR: 35.5 } — une entrée par devise, jamais de conversion. */
function sumByCurrency(rows, field) {
  const totals = {};
  rows.forEach((row) => {
    if (row[field] == null) return;
    totals[row.devise] = roundAmount((totals[row.devise] || 0) + row[field]);
  });
  return totals;
}

function balanceByCurrency(collected, paid) {
  const currencies = new Set([...Object.keys(collected), ...Object.keys(paid)]);
  const balance = {};
  currencies.forEach((code) => {
    balance[code] = roundAmount((collected[code] || 0) - (paid[code] || 0));
  });
  return balance;
}

function byDateDesc(a, b) {
  return (b.date || "").localeCompare(a.date || "") || String(b.numero).localeCompare(String(a.numero));
}

/**
 * Contrôle TVA d'une entreprise sur une période.
 * @param {{ periode?: string, annee?: string, mois?: string, trimestre?: string, consolide?: string }} query
 */
export async function getTvaControl(companyId, query = {}) {
  const company = await getActiveCompany(companyId);
  const scope = await resolveScope(company, query.consolide !== "0");

  const emitted = await listEmittedInvoices(scope.entities);
  const received = await listReceivedInvoices(scope.entities);

  const availableYears = [
    ...new Set(
      [...emitted, ...received]
        .map((row) => Number(row.date?.slice(0, 4)))
        .filter(Boolean),
    ),
  ].sort((a, b) => b - a);

  const period = resolvePeriod(query, availableYears);
  const inPeriod = (row) => row.date && row.date >= period.start && row.date <= period.end;
  const emittedRows = emitted.filter(inPeriod).sort(byDateDesc);
  const receivedRows = received.filter(inPeriod).sort(byDateDesc);

  const collected = sumByCurrency(emittedRows, "tva");
  const paid = sumByCurrency(receivedRows, "tva");

  return {
    company: { id: company.id, name: company.name, companyType: company.company_type },
    scope,
    period,
    availableYears,
    emises: {
      rows: emittedRows,
      totalTva: collected,
      totalMontant: sumByCurrency(emittedRows, "montant"),
      sansTva: emittedRows.filter((row) => row.tva == null).length,
    },
    recues: {
      rows: receivedRows,
      totalTva: paid,
      totalMontant: sumByCurrency(receivedRows, "montant"),
    },
    totals: {
      collectee: collected,
      payee: paid,
      solde: balanceByCurrency(collected, paid),
    },
  };
}

function validateImportRow(raw, line, fallbackCurrency) {
  const errors = [];
  const date = toIsoDate(raw?.date);
  const emetteur = String(raw?.emetteur ?? "").trim().slice(0, 200);
  const numero = String(raw?.numero ?? "").trim().slice(0, 80);
  const montant = parseDecimal(raw?.montant);
  const tva = parseDecimal(raw?.tva);
  const deviseRaw = String(raw?.devise ?? "").trim();
  const devise = deviseRaw ? normalizeCurrency(deviseRaw) : fallbackCurrency;

  if (!date) errors.push("date invalide (JJ/MM/AAAA attendu)");
  if (!emetteur) errors.push("émetteur manquant");
  if (!numero) errors.push("numéro de facture manquant");
  if (!(montant > 0)) errors.push("montant de la facture invalide");
  if (!(tva >= 0)) errors.push("montant de TVA invalide");
  else if (montant > 0 && tva > montant) errors.push("TVA supérieure au montant de la facture");
  if (!devise) errors.push(`devise « ${deviseRaw} » inconnue (code ISO attendu : XOF, EUR…)`);

  let fichier = null;
  if (raw?.fichier) {
    const name = sanitizeFileName(raw.fichier.name) || "facture.pdf";
    try {
      const checked = validateDocumentSource(raw.fichier.dataUrl, {
        declaredType: raw.fichier.type,
        fileName: name,
      });
      fichier = { name, type: checked.mimeType, url: checked.url };
    } catch (err) {
      errors.push(`justificatif refusé (${err.message})`);
    }
  }

  if (errors.length) return { error: { line, message: errors.join(", ") } };
  return {
    value: {
      line,
      date,
      emetteur,
      numero,
      montant: roundAmount(montant),
      tva: roundAmount(tva),
      devise,
      fichier,
    },
  };
}

/**
 * Import des factures reçues. Tout ou rien : la moindre ligne invalide bloque l'import.
 * Les factures déjà enregistrées (même émetteur + numéro) sont ignorées.
 * Une ligne peut porter son justificatif (factures PDF saisies à l'import).
 * @param {Array<{date, emetteur, numero, montant, tva, devise, fichier?: {name, type, dataUrl}}>} rows
 * @param {number|string|null} entityId siège (par défaut) ou filiale destinataire des factures
 */
export async function importFacturesRecues(companyId, rows, entityId = null, audit = {}) {
  const company = await resolveTargetEntity(await getActiveCompany(companyId), entityId);
  if (!Array.isArray(rows) || rows.length === 0) {
    throw httpError(400, "Aucune facture à importer");
  }
  if (rows.length > MAX_IMPORT_ROWS) {
    throw httpError(400, `Import limité à ${MAX_IMPORT_ROWS} factures par fichier`);
  }
  if (rows.filter((row) => row?.fichier).length > MAX_FILES_PER_UPLOAD) {
    throw httpError(400, `${MAX_FILES_PER_UPLOAD} justificatifs maximum par import`);
  }

  const fallbackCurrency = await defaultCurrency(company);
  const errors = [];
  const valid = [];
  rows.forEach((raw, index) => {
    const line = Number(raw?.line) || index + 2;
    const result = validateImportRow(raw, line, fallbackCurrency);
    if (result.error) errors.push(result.error);
    else valid.push(result.value);
  });
  if (errors.length) {
    throw httpError(400, `${errors.length} ligne(s) invalide(s) : corrigez le fichier puis réessayez`, {
      errors,
    });
  }

  const skipped = [];
  const seen = new Set();
  const imported = await tx(async (db) => {
    let count = 0;
    for (const row of valid) {
      const key = `${row.emetteur.toLowerCase()}|${row.numero.toLowerCase()}`;
      const exists =
        seen.has(key) ||
        (await db.one(
          `SELECT id FROM factures_recues
           WHERE company_id = ? AND lower(emetteur) = lower(?) AND lower(numero) = lower(?)
             AND deleted_at IS NULL`,
          [company.id, row.emetteur, row.numero],
        ));
      if (exists) {
        skipped.push({ line: row.line, emetteur: row.emetteur, numero: row.numero });
        continue;
      }
      seen.add(key);
      await db.run(
        `INSERT INTO factures_recues
           (company_id, date, emetteur, numero, montant_ttc, montant_tva, devise, source, created_by,
            fichier_nom, fichier_type, fichier_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          company.id,
          row.date,
          row.emetteur,
          row.numero,
          row.montant,
          row.tva,
          row.devise,
          row.fichier ? "saisie" : "import",
          audit.actorId || null,
          row.fichier?.name || null,
          row.fichier?.type || null,
          row.fichier?.url || null,
        ],
      );
      count += 1;
    }
    return count;
  });

  await logActivity({
    type: "invoices_received_imported",
    label: "Factures reçues importées",
    detail: `${imported} facture(s) — ${company.name}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });

  return { imported, skipped };
}

/** Facture reçue de l'entreprise ou d'une de ses filiales ; 404 sinon. */
async function findOwnedFactureRecue(companyId, factureId, columns) {
  const owner = await getActiveCompany(companyId);
  const row = await one(
    `SELECT ${columns} FROM factures_recues WHERE id = ? AND deleted_at IS NULL`,
    [Number(factureId)],
  );
  if (!row) throw httpError(404, "Facture reçue introuvable");
  try {
    return { row, company: await resolveTargetEntity(owner, row.company_id) };
  } catch {
    throw httpError(404, "Facture reçue introuvable");
  }
}

/** Justificatif d'une facture reçue : { name, type, url } (data URL). */
export async function getFactureRecueFichier(companyId, factureId) {
  const { row } = await findOwnedFactureRecue(
    companyId,
    factureId,
    "id, company_id, fichier_nom, fichier_type, fichier_url",
  );
  const url = safeStoredUrl(row.fichier_url);
  if (!url) throw httpError(404, "Aucun justificatif pour cette facture");
  return { name: row.fichier_nom || "facture.pdf", type: row.fichier_type || "application/pdf", url };
}

export async function deleteFactureRecue(companyId, factureId, audit = {}) {
  const { row, company } = await findOwnedFactureRecue(
    companyId,
    factureId,
    "id, company_id, emetteur, numero",
  );

  await run("UPDATE factures_recues SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?", [row.id]);
  await logActivity({
    type: "invoice_received_deleted",
    label: "Facture reçue supprimée",
    detail: `${row.emetteur} n°${row.numero} — ${company.name}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });
  return { id: row.id, deleted: true };
}
