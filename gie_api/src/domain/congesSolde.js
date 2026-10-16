export const CONGES_PAYES_TOTAL = 30;

export const CONGES_HORS_SOLDE = [
  "Congé sans solde",
  "Congé maternité",
  "Congé paternité",
];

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

function sumCongesDays(
  conges,
  { statut, surSoldeOnly = true, excludeId = null } = {},
) {
  return conges
    .filter((c) => !excludeId || String(c.id) !== String(excludeId))
    .filter((c) => !statut || String(c.statut) === statut)
    .filter((c) => !surSoldeOnly || isCongeSurSolde(c.typeConge))
    .reduce((s, c) => s + (Number(c.nbJours) || 0), 0);
}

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
