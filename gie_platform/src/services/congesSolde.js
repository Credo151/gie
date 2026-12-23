/**
 * Soldes de congés par type et par année civile.
 * Copie conforme : gie_api/src/domain/congesSolde.js (garder les deux alignées).
 *
 * Un type a un quota annuel (`annualDays`) ou aucun (`null` = hors quota, non décompté).
 * Le quota est disponible dès le 1er janvier ; le reliquat de l'année précédente est
 * reporté dans la limite de `carryOverMax`, à partir de la 2e année d'existence du type.
 * Une demande compte pour l'année de sa date de début.
 *
 * Un type hors quota marqué `deductibleFromAnnual` (ex. Permission) peut, demande par
 * demande (`deduireCongeAnnuel`), être imputé sur le congé annuel.
 */

export const DEFAULT_LEAVE_TYPES = [
  { label: "Congé annuel", annualDays: 30, carryOverMax: 0, deductibleFromAnnual: false },
  { label: "Congé maladie", annualDays: null, carryOverMax: 0, deductibleFromAnnual: false },
  { label: "Permission", annualDays: null, carryOverMax: 0, deductibleFromAnnual: true },
  { label: "Congé sans solde", annualDays: null, carryOverMax: 0, deductibleFromAnnual: false },
  { label: "Congé maternité", annualDays: null, carryOverMax: 0, deductibleFromAnnual: false },
  { label: "Congé paternité", annualDays: null, carryOverMax: 0, deductibleFromAnnual: false },
];

export function normalizeLeaveLabel(label) {
  return String(label || "").trim().toLowerCase();
}

export function findLeaveType(types, label) {
  const key = normalizeLeaveLabel(label);
  if (!key) return null;
  return (types || []).find((t) => normalizeLeaveLabel(t.label) === key) || null;
}

export function isUnlimitedLeaveType(type) {
  return !type || type.annualDays == null;
}

/** Congé annuel : type à quota dont le libellé contient « annuel », sinon le premier type à quota. */
export function findAnnualLeaveType(types) {
  const quota = (types || []).filter((t) => !isUnlimitedLeaveType(t));
  return quota.find((t) => normalizeLeaveLabel(t.label).includes("annuel")) || quota[0] || null;
}

export function isDeductibleLeaveType(type) {
  return Boolean(type && isUnlimitedLeaveType(type) && type.deductibleFromAnnual);
}

/** Une demande imputée sur le congé annuel (permission « à déduire »). */
export function isDeductedFromAnnual(conge) {
  return conge?.deduireCongeAnnuel === true;
}

function yearFromText(value) {
  const text = String(value || "").trim();
  const iso = /^(\d{4})-\d{2}/.exec(text);
  if (iso) return Number(iso[1]);
  const fr = /^\d{1,2}\/\d{1,2}\/(\d{4})/.exec(text);
  if (fr) return Number(fr[1]);
  return null;
}

/** Année de rattachement d'une demande (date de début, sinon date de la demande). */
export function congeYear(conge, fallbackYear = new Date().getFullYear()) {
  return (
    yearFromText(conge?.dateDebut) ??
    yearFromText(conge?.dateDebutLabel) ??
    yearFromText(conge?.dateDemande) ??
    fallbackYear
  );
}

function round(value) {
  return Math.round(value * 100) / 100;
}

/** Jours imputés sur un type ; le congé annuel absorbe aussi les demandes « à déduire ». */
function sumDays(conges, { type, year, statut, excludeId, isAnnual = false }) {
  return conges
    .filter((c) => excludeId == null || String(c.id) !== String(excludeId))
    .filter((c) => String(c.statut) === statut)
    .filter(
      (c) =>
        normalizeLeaveLabel(c.typeConge) === normalizeLeaveLabel(type.label) ||
        (isAnnual && isDeductedFromAnnual(c)),
    )
    .filter((c) => congeYear(c, year) === year)
    .reduce((s, c) => s + (Number(c.nbJours) || 0), 0);
}

function carryOverFor(type, mine, year, isAnnual) {
  const max = Number(type.carryOverMax) || 0;
  if (isUnlimitedLeaveType(type) || max <= 0) return 0;
  const createdYear = yearFromText(type.createdAt);
  if (createdYear != null && createdYear >= year) return 0;
  const usedPrev = sumDays(mine, { type, year: year - 1, statut: "Validé", isAnnual });
  return round(Math.min(max, Math.max(0, Number(type.annualDays) - usedPrev)));
}

/**
 * Solde de chaque type pour un employé et une année.
 * Types inactifs : affichés seulement s'ils ont des jours sur l'année.
 */
export function computeLeaveBalances({
  types,
  conges,
  employeId,
  year = new Date().getFullYear(),
  excludeCongeId = null,
}) {
  const mine = (conges || []).filter((c) => String(c.employeId) === String(employeId));
  const annual = findAnnualLeaveType(types);

  return (types || [])
    .map((type) => {
      const isAnnual = annual != null && type === annual;
      const opts = { type, year, excludeId: excludeCongeId, isAnnual };
      const used = sumDays(mine, { ...opts, statut: "Validé" });
      const pending = sumDays(mine, { ...opts, statut: "En attente" });
      const unlimited = isUnlimitedLeaveType(type);
      const annualDays = unlimited ? null : Number(type.annualDays) || 0;
      const carryOver = carryOverFor(type, mine, year, isAnnual);
      const available = unlimited ? null : round(annualDays + carryOver);
      return {
        id: type.id ?? null,
        label: type.label,
        isActive: type.isActive !== false,
        unlimited,
        isAnnual,
        deductibleFromAnnual: isDeductibleLeaveType(type),
        annualDays,
        carryOver,
        available,
        used: round(used),
        pending: round(pending),
        remaining: unlimited ? null : round(Math.max(0, available - used - pending)),
      };
    })
    .filter((b) => b.isActive || b.used > 0 || b.pending > 0);
}

export function pickAnnualBalance(balances) {
  const quota = (balances || []).filter((b) => !b.unlimited);
  return quota.find((b) => b.isAnnual) || quota[0] || null;
}

/** Bandeau « Solde annuel » : uniquement le congé annuel (les autres types restent dans le détail). */
export function summarizeLeaveBalances(balances) {
  const annual = pickAnnualBalance(balances);
  const value = (key) => round(Number(annual?.[key]) || 0);
  return {
    total: value("available"),
    used: value("used"),
    reserved: value("pending"),
    remaining: value("remaining"),
  };
}

/**
 * Vérifie une demande contre le solde de son type, pour l'année de sa date de début.
 * Une demande « à déduire » d'un type déductible est vérifiée contre le congé annuel.
 * `allowInactive` : valider une demande existante d'un type désactivé depuis, ou
 * d'un ancien libellé libre absent du catalogue (alors non décompté).
 */
export function validateCongeAgainstSolde({
  types,
  conges,
  employeId,
  typeConge,
  nbJours,
  dateDebut = null,
  deduireCongeAnnuel = false,
  excludeCongeId = null,
  allowInactive = false,
}) {
  const type = findLeaveType(types, typeConge);
  if (!type) {
    if (allowInactive) return { ok: true, type: null, deduireCongeAnnuel: false };
    return { ok: false, message: "Type de congé inconnu pour cette entreprise." };
  }
  if (!allowInactive && type.isActive === false) {
    return { ok: false, message: `Le type « ${type.label} » n'est plus disponible.` };
  }

  const days = Number(nbJours);
  if (!Number.isFinite(days) || days <= 0) {
    return { ok: false, message: "Nombre de jours invalide." };
  }

  const deduct = Boolean(deduireCongeAnnuel) && isDeductibleLeaveType(type);
  const target = deduct ? findAnnualLeaveType(types) : type;
  if (deduct && !target) {
    return { ok: false, message: "Aucun congé annuel n'est défini pour cette entreprise." };
  }
  if (isUnlimitedLeaveType(target)) {
    return { ok: true, type, deduireCongeAnnuel: false };
  }

  const year = congeYear({ dateDebut });
  const balance = computeLeaveBalances({
    types: (types || []).map((t) => (t === target ? { ...t, isActive: true } : t)),
    conges,
    employeId,
    year,
    excludeCongeId,
  }).find((b) => b.label === target.label);
  const remaining = balance?.remaining ?? 0;

  if (days > remaining) {
    const quoi = deduct ? `« ${target.label} » (déduction de la ${type.label.toLowerCase()})` : `« ${target.label} »`;
    return {
      ok: false,
      type,
      remaining,
      message: `Solde insuffisant pour ${quoi} (${year}) : il reste ${remaining} jour(s), vous demandez ${days} jour(s).`,
    };
  }

  return { ok: true, type, remaining, deduireCongeAnnuel: deduct };
}

/** Synthèse affichée dans le portail et la fiche employé. */
export function computeCongesSummary(conges, employeId, types, year = new Date().getFullYear()) {
  const mine = (conges || []).filter((c) => String(c.employeId) === String(employeId));
  const balances = computeLeaveBalances({ types, conges: mine, employeId, year });
  return {
    ...summarizeLeaveBalances(balances),
    pending: mine.filter((c) => String(c.statut) === "En attente").length,
    year,
    balances,
    items: mine,
  };
}
