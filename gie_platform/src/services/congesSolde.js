/** Solde annuel de congés payés (règle RH commune). */
export const CONGES_PAYES_TOTAL = 30;

/**
 * Types exclus du solde annuel (ne décomptent pas les 30 jours).
 * Tous les autres types (annuel, maladie, permission…) consomment le solde.
 */
export const CONGES_HORS_SOLDE = [
  "Congé sans solde",
  "Congé maternité",
  "Congé paternité",
];

/** @deprecated Préférer isCongeSurSolde — liste indicative des types sur solde. */
export const CONGES_SUR_SOLDE = [
  "Congé annuel",
  "Congé maladie",
  "Permission",
];

export function isCongeSurSolde(typeConge) {
  if (!typeConge) return false;
  return !CONGES_HORS_SOLDE.includes(typeConge);
}

function filterCongesEmploye(conges, employeId) {
  return (conges || []).filter(
    (c) => String(c.employeId) === String(employeId),
  );
}

function sumCongesDays(conges, { statut, surSoldeOnly = true, excludeId = null } = {}) {
  return conges
    .filter((c) => !excludeId || String(c.id) !== String(excludeId))
    .filter((c) => !statut || String(c.statut) === statut)
    .filter((c) => !surSoldeOnly || isCongeSurSolde(c.typeConge))
    .reduce((s, c) => s + (Number(c.nbJours) || 0), 0);
}

/**
 * Solde disponible pour une nouvelle demande ou une validation.
 */
export function getSoldeDisponible(
  conges,
  employeId,
  excludeCongeId = null,
  total = CONGES_PAYES_TOTAL,
) {
  const mine = filterCongesEmploye(conges, employeId);
  const used = sumCongesDays(mine, { statut: "Validé", surSoldeOnly: true });
  const reserved = sumCongesDays(mine, {
    statut: "En attente",
    surSoldeOnly: true,
    excludeId: excludeCongeId,
  });

  return {
    used,
    reserved,
    total,
    remaining: Math.max(0, total - used - reserved),
  };
}

/** Synthèse congés pour un employé. */
export function computeCongesSummary(conges, employeId, total = CONGES_PAYES_TOTAL) {
  const mine = filterCongesEmploye(conges, employeId);
  const solde = getSoldeDisponible(conges, employeId, null, total);
  const pending = mine.filter((c) => String(c.statut) === "En attente").length;

  return {
    used: solde.used,
    reserved: solde.reserved,
    total: solde.total,
    remaining: solde.remaining,
    pending,
    items: mine,
  };
}

/**
 * Vérifie qu'une demande ne dépasse pas le solde restant.
 */
export function validateCongeAgainstSolde({
  employeId,
  nbJours,
  typeConge,
  conges,
  excludeCongeId = null,
}) {
  if (!isCongeSurSolde(typeConge)) {
    return { ok: true };
  }

  const days = Number(nbJours);
  if (!Number.isFinite(days) || days <= 0) {
    return { ok: false, message: "Nombre de jours invalide." };
  }

  const { remaining } = getSoldeDisponible(conges, employeId, excludeCongeId);

  if (days > remaining) {
    return {
      ok: false,
      remaining,
      message: `Solde insuffisant : il vous reste ${remaining} jour(s) disponible(s), vous demandez ${days} jour(s).`,
    };
  }

  return { ok: true, remaining };
}
