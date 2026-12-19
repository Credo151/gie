import { many, one, run, tx } from "../db/client.js";
import { computePayroll } from "../domain/payroll.js";
import { listEmployes } from "./employesService.js";
import { getFiscalSettings, payrollOptions } from "./fiscalConfigService.js";
import {
  BULLETIN_STATUTS,
  getDateDisponibiliteForPeriod,
  getPeriodeForMonth,
  isBulletinVisibleToEmployee,
  mapBulletinRow,
  MOIS_LABELS,
} from "../utils/paieHelpers.js";

async function getPaieSettings(companyId) {
  const row = await one(
    `SELECT paie_auto_day AS "autoDay", paie_auto_last_month AS "lastMonth"
     FROM company_settings WHERE company_id = ? LIMIT 1`,
    [Number(companyId)],
  );

  return {
    autoDay: row?.autoDay ?? 1,
    lastMonth: row?.lastMonth ?? null,
  };
}

async function setPaieLastAutoMonth(companyId, yyyyMm) {
  await run(
    `UPDATE company_settings SET paie_auto_last_month = ?, updated_at = CURRENT_TIMESTAMP
     WHERE company_id = ?`,
    [yyyyMm, Number(companyId)],
  );
}

/**
 * Détail figé sur le bulletin : les taux de l'époque restent lisibles si la configuration change,
 * et le salaire de base / les éléments permettent de le recalculer.
 */
function payrollDetailsJson(payroll, devise) {
  return JSON.stringify({
    version: 2,
    devise: devise || "XOF",
    salaireBase: payroll.salaireBase,
    gains: payroll.gains,
    retenuesEmploye: payroll.retenuesEmploye,
    gainsNonSoumis: payroll.gainsNonSoumis,
    arrondi: payroll.arrondi,
    decimales: payroll.decimales,
    cotisations: payroll.lines,
    chargesPatronales: payroll.chargesPatronales,
    coutSalarialTotal: payroll.coutSalarialTotal,
  });
}

const SALARY_CURRENCY_ALIASES = {
  EURO: "EUR",
  EUROS: "EUR",
  DOLLAR: "USD",
  DOLLARS: "USD",
  FCFA: "XOF",
  CFA: "XOF",
};

/** Devise du salaire sur la fiche (EUR, USD, XOF…), pas celle du pays de l'entreprise. */
function salaryCurrency(emp, fallback = "XOF") {
  const raw = String(emp?.formData?.financier?.devise || "")
    .trim()
    .toUpperCase();
  if (!raw) return fallback;
  return SALARY_CURRENCY_ALIASES[raw] || raw;
}

/** Salaire de base et éléments de rémunération (fiche employé › financier). */
function payrollInput(emp) {
  const financier = emp?.formData?.financier || {};
  return {
    salaireBase: Number(financier.salaireBase || 0),
    elements: Array.isArray(financier.elementsRemuneration) ? financier.elementsRemuneration : [],
  };
}

/**
 * Recalcule les bulletins avec la configuration fiscale actuelle de l'entreprise
 * et la fiche financière actuelle des employés (à défaut, le brut déjà enregistré).
 * Par défaut seuls les bulletins « En attente » ; `includePaid` reprend aussi les « Payé ».
 * @returns {Promise<number>} nombre de bulletins recalculés
 */
export async function recalculateBulletins(
  companyId,
  { includePaid = false, employeId = null, mois = null, annee = null } = {},
) {
  const statuts = includePaid ? ["En attente", "Payé"] : ["En attente"];
  const employes = new Map((await listEmployes(companyId)).map((emp) => [emp.id, emp]));
  return tx(async (db) => {
    const { config } = await getFiscalSettings(companyId, db);
    const options = payrollOptions(config);
    let sql = `SELECT id, employe_id, salaire_brut, full_name, email, departement, poste, avatar_url
       FROM bulletins_paie
       WHERE company_id = ? AND statut IN (${statuts.map(() => "?").join(", ")})`;
    const params = [Number(companyId), ...statuts];
    if (employeId != null && employeId !== "") {
      sql += " AND employe_id = ?";
      params.push(Number(employeId));
    }
    if (mois != null && mois !== "") {
      sql += " AND mois = ?";
      params.push(Number(mois));
    }
    if (annee != null && annee !== "") {
      sql += " AND annee = ?";
      params.push(Number(annee));
    }
    sql += " ORDER BY id";

    const rows = await db.many(sql, params);
    for (const row of rows) {
      const employe = employes.get(row.employe_id);
      const input = payrollInput(employe);
      const payroll = computePayroll(
        input.salaireBase > 0 ? input : { salaireBase: row.salaire_brut },
        config.cotisations,
        options,
      );
      const fullName = employe?.fullName || row.full_name || "";
      const email = employe?.formData?.personnel?.email || row.email || "";
      const departement =
        employe?.departement ||
        employe?.formData?.professionnel?.departement ||
        row.departement ||
        "";
      const poste =
        employe?.poste ||
        employe?.formData?.professionnel?.poste ||
        row.poste ||
        "";
      const avatarUrl = employe ? (employe.avatarUrl ?? null) : (row.avatar_url ?? null);

      await db.run(
        `UPDATE bulletins_paie
         SET full_name = ?, email = ?, departement = ?, poste = ?, avatar_url = ?,
             salaire_brut = ?, retenues = ?, net_a_payer = ?, details_json = ?,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          fullName,
          email,
          departement,
          poste,
          avatarUrl,
          payroll.salaireBrut,
          payroll.retenues,
          payroll.netAPayer,
          payrollDetailsJson(payroll, salaryCurrency(employe, config.general?.devise || "XOF")),
          row.id,
        ],
      );
    }
    return rows.length;
  });
}

function sortBulletins(list) {
  return [...list].sort((a, b) => {
    const periodA = Number(a.annee) * 100 + Number(a.mois);
    const periodB = Number(b.annee) * 100 + Number(b.mois);
    if (periodB !== periodA) return periodB - periodA;
    return String(a.fullName).localeCompare(String(b.fullName), "fr");
  });
}

export async function listBulletins(companyId, filters = {}) {
  let sql = `SELECT * FROM bulletins_paie WHERE company_id = ?`;
  const params = [Number(companyId)];

  if (filters.employeId != null && filters.employeId !== "") {
    sql += " AND employe_id = ?";
    params.push(Number(filters.employeId));
  }
  if (filters.mois != null && filters.mois !== "") {
    sql += " AND mois = ?";
    params.push(Number(filters.mois));
  }
  if (filters.annee != null && filters.annee !== "") {
    sql += " AND annee = ?";
    params.push(Number(filters.annee));
  }
  if (filters.departement) {
    sql += " AND departement = ?";
    params.push(String(filters.departement));
  }
  if (filters.statut) {
    sql += " AND statut = ?";
    params.push(String(filters.statut));
  }

  sql += " ORDER BY annee DESC, mois DESC, full_name ASC";

  let rows = (await many(sql, params)).map(mapBulletinRow);

  // Espace employé : uniquement les bulletins validés / payés (plus de publication auto à date).
  if (filters.disponibleOnly || filters.publishedOnly) {
    rows = rows.filter((b) => isBulletinVisibleToEmployee(b));
  }

  return sortBulletins(rows);
}

export async function getBulletinById(id, companyId, db = { one }) {
  const row = await db.one(
    `SELECT * FROM bulletins_paie WHERE id = ? AND company_id = ?`,
    [Number(id), Number(companyId)],
  );
  return mapBulletinRow(row);
}

export async function generateBulletinsForMonth(companyId, mois, annee, options = {}) {
  const m = Number(mois);
  const y = Number(annee);

  if (!m || m < 1 || m > 12 || !y) {
    const err = new Error("Mois et année invalides");
    err.status = 400;
    throw err;
  }

  const periode = getPeriodeForMonth(m, y);
  const periodeLabel = `${MOIS_LABELS[m - 1]} ${y}`;
  const dateDisponibilite =
    options.datePaiement || getDateDisponibiliteForPeriod(m, y);
  const defaultStatut = options.defaultStatut || "En attente";

  const { config } = await getFiscalSettings(companyId);
  const calculOptions = payrollOptions(config);
  const employes = await listEmployes(companyId);
  const existing = await listBulletins(companyId, { mois: m, annee: y });
  const existingKeys = new Set(
    existing.map((b) => `${b.employeId}-${b.mois}-${b.annee}`),
  );

  const generated = [];
  const skipped = [];

  await tx(async (db) => {
    for (const emp of employes) {
      const key = `${emp.id}-${m}-${y}`;
      if (existingKeys.has(key)) {
        skipped.push({ employeId: emp.id, reason: "already-exists" });
        continue;
      }

      if (String(emp.statut).toLowerCase() !== "actif") {
        skipped.push({ employeId: emp.id, reason: "statut not actif" });
        continue;
      }

      const input = payrollInput(emp);
      if (!Number.isFinite(input.salaireBase) || input.salaireBase <= 0) {
        skipped.push({ employeId: emp.id, reason: "no salaireBase" });
        continue;
      }

      const payroll = computePayroll(input, config.cotisations, calculOptions);

      const { id } = await db.run(
        `
        INSERT INTO bulletins_paie (
          company_id, employe_id, matricule, full_name, email, departement, poste,
          mois, annee, periode_label, periode_debut, periode_fin, periode_range,
          date_disponibilite, salaire_brut, retenues, net_a_payer, details_json, statut,
          date_paiement, avatar_url
        ) VALUES (
          @companyId, @employeId, @matricule, @fullName, @email, @departement, @poste,
          @mois, @annee, @periodeLabel, @periodeDebut, @periodeFin, @periodeRange,
          @dateDisponibilite, @salaireBrut, @retenues, @netAPayer, @detailsJson, @statut,
          @datePaiement, @avatarUrl
        )
      `,
        {
          companyId: Number(companyId),
          employeId: emp.id,
          matricule: emp.matricule || "",
          fullName: emp.fullName || "",
          email: emp?.formData?.personnel?.email || "",
          departement:
            emp.departement || emp?.formData?.professionnel?.departement || "",
          poste: emp.poste || emp?.formData?.professionnel?.poste || "",
          mois: m,
          annee: y,
          periodeLabel,
          periodeDebut: periode.debut,
          periodeFin: periode.fin,
          periodeRange: periode.label,
          dateDisponibilite,
          salaireBrut: payroll.salaireBrut,
          retenues: payroll.retenues,
          netAPayer: payroll.netAPayer,
          detailsJson: payrollDetailsJson(
            payroll,
            salaryCurrency(emp, config.general?.devise || "XOF"),
          ),
          statut: defaultStatut,
          datePaiement: dateDisponibilite,
          avatarUrl: emp.avatarUrl ?? null,
        },
      );

      generated.push(await getBulletinById(id, companyId, db));
      existingKeys.add(key);
    }
  });

  return { generated, skipped };
}

export async function autoGenerateIfDue(companyId, options = {}) {
  const settings = await getPaieSettings(companyId);
  const configuredDay = settings.autoDay ?? 1;
  const now = new Date();

  if (now.getDate() < configuredDay) {
    return { ran: false, reason: "not-yet" };
  }

  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const targetYear = prev.getFullYear();
  const targetMonth = prev.getMonth() + 1;
  const targetYm = `${targetYear}-${String(targetMonth).padStart(2, "0")}`;

  if (settings.lastMonth === targetYm) {
    return { ran: false, reason: "already-generated" };
  }

  const dateDisponibilite = getDateDisponibiliteForPeriod(
    targetMonth,
    targetYear,
  );

  const result = await generateBulletinsForMonth(companyId, targetMonth, targetYear, {
    defaultStatut: "En attente",
    datePaiement: dateDisponibilite,
    ...options,
  });

  await setPaieLastAutoMonth(companyId, targetYm);

  return { ran: true, result, target: targetYm };
}

export async function updateBulletinStatut(id, companyId, statut) {
  if (!BULLETIN_STATUTS.includes(statut)) {
    const err = new Error("Statut invalide");
    err.status = 400;
    throw err;
  }

  const existing = await getBulletinById(id, companyId);
  if (!existing) {
    const err = new Error("Bulletin introuvable");
    err.status = 404;
    throw err;
  }

  await run(
    `UPDATE bulletins_paie SET statut = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND company_id = ?`,
    [statut, Number(id), Number(companyId)],
  );

  return getBulletinById(id, companyId);
}

export function computeMasseSalariale(bulletins) {
  return (bulletins || []).reduce(
    (sum, b) => sum + (Number(b.netAPayer) || 0),
    0,
  );
}
