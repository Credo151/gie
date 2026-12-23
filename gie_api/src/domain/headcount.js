/**
 * Règles de facturation à l'effectif : qui compte, période, quota et tolérance.
 * Fonctions pures, sans accès base (voir services/headcountService.js).
 */

/** Statuts RH facturables. « Inactif » = salarié sorti, fiche conservée. */
export const BILLABLE_EMPLOYEE_STATUSES = ["Actif", "En congé"];

/** Marge au-delà du quota avant blocage des créations (en %). */
export const DEFAULT_QUOTA_TOLERANCE_PCT = 10;

/** Part du quota à partir de laquelle l'entreprise est prévenue qu'elle approche du plafond (en %). */
export const DEFAULT_QUOTA_WARN_PCT = 80;

/** Niveaux d'alerte, du plus léger au plus grave. */
export const QUOTA_ALERT_LEVEL = {
  NONE: "none",
  NEAR: "near",
  REACHED: "reached",
  TOLERANCE: "tolerance",
  BLOCKED: "blocked",
};

const ALERT_RANK = {
  [QUOTA_ALERT_LEVEL.NONE]: 0,
  [QUOTA_ALERT_LEVEL.NEAR]: 1,
  [QUOTA_ALERT_LEVEL.REACHED]: 2,
  [QUOTA_ALERT_LEVEL.TOLERANCE]: 3,
  [QUOTA_ALERT_LEVEL.BLOCKED]: 4,
};

export function alertRank(level) {
  return ALERT_RANK[level] ?? 0;
}

export const QUOTA_STATUS = {
  UNLIMITED: "unlimited",
  OK: "ok",
  TOLERANCE: "tolerance",
  EXCEEDED: "exceeded",
};

/** Une fiche sans statut est une fiche active (anciennes données). */
export function isBillableStatut(statut) {
  return BILLABLE_EMPLOYEE_STATUSES.includes(statut || "Actif");
}

/** Période de facturation « AAAA-MM » en UTC. */
export function billingPeriod(date = new Date()) {
  return date.toISOString().slice(0, 7);
}

export function normalizeTolerancePct(value) {
  const pct = Number(value);
  if (!Number.isFinite(pct)) return DEFAULT_QUOTA_TOLERANCE_PCT;
  return Math.min(100, Math.max(0, Math.round(pct)));
}

export function normalizeWarnPct(value) {
  const pct = Number(value);
  if (!Number.isFinite(pct)) return DEFAULT_QUOTA_WARN_PCT;
  return Math.min(99, Math.max(1, Math.round(pct)));
}

/**
 * Quota contractuel et plafond de tolérance (arrondi au supérieur : 5 employés à 10 % → 6).
 * @param {number|null} quota null = illimité
 */
export function quotaLimits(quota, tolerancePct = DEFAULT_QUOTA_TOLERANCE_PCT) {
  const pct = normalizeTolerancePct(tolerancePct);
  if (quota == null) return { quota: null, tolerancePct: pct, hardLimit: null };
  const base = Math.max(0, Math.floor(Number(quota)));
  return {
    quota: base,
    tolerancePct: pct,
    hardLimit: base + Math.ceil((base * pct) / 100),
  };
}

export function quotaStatus(count, limits) {
  if (limits.quota == null) return QUOTA_STATUS.UNLIMITED;
  if (count > limits.hardLimit) return QUOTA_STATUS.EXCEEDED;
  if (count > limits.quota) return QUOTA_STATUS.TOLERANCE;
  return QUOTA_STATUS.OK;
}

/** Effectif à partir duquel l'alerte « proche du plafond » se déclenche (au moins 1). */
export function warnThreshold(quota, warnPct = DEFAULT_QUOTA_WARN_PCT) {
  if (quota == null) return null;
  return Math.max(1, Math.ceil((quota * normalizeWarnPct(warnPct)) / 100));
}

/**
 * Niveau d'alerte d'un effectif :
 * near (≥ seuil), reached (= quota), tolerance (au-delà du quota, plafond non atteint),
 * blocked (plafond de tolérance atteint : plus aucun ajout possible).
 */
export function quotaAlertLevel(count, limits, warnPct = DEFAULT_QUOTA_WARN_PCT) {
  if (limits.quota == null) return QUOTA_ALERT_LEVEL.NONE;
  if (count >= limits.hardLimit) return QUOTA_ALERT_LEVEL.BLOCKED;
  if (count > limits.quota) return QUOTA_ALERT_LEVEL.TOLERANCE;
  if (count >= limits.quota) return QUOTA_ALERT_LEVEL.REACHED;
  if (count >= warnThreshold(limits.quota, warnPct)) return QUOTA_ALERT_LEVEL.NEAR;
  return QUOTA_ALERT_LEVEL.NONE;
}

/**
 * Message à afficher à l'entreprise pour un niveau d'alerte.
 * @param {{ current: number, quota: number, hardLimit: number, tolerancePct: number, isGroup?: boolean }} usage
 */
export function quotaAlertMessage(level, usage) {
  const { current, quota, hardLimit, tolerancePct, isGroup = false } = usage;
  const scope = isGroup ? "votre groupe" : "votre entreprise";
  const hasTolerance = hardLimit > quota;
  switch (level) {
    case QUOTA_ALERT_LEVEL.NEAR:
      return `Vous approchez du plafond de votre offre : ${current} employés facturables sur ${quota} inclus pour ${scope}. Pensez à augmenter votre plafond ou à passer à l'offre supérieure.`;
    case QUOTA_ALERT_LEVEL.REACHED:
      return hasTolerance
        ? `Quota atteint : ${current} employés facturables sur ${quota} inclus pour ${scope}. Une marge de tolérance de ${tolerancePct} % (jusqu'à ${hardLimit}) est encore possible, puis les ajouts seront bloqués. Augmentez votre plafond ou passez à l'offre supérieure.`
        : `Quota atteint : ${current} employés facturables sur ${quota} inclus pour ${scope}. Les ajouts sont bloqués : augmentez votre plafond ou passez à l'offre supérieure.`;
    case QUOTA_ALERT_LEVEL.TOLERANCE:
      return `Quota dépassé : ${current} employés facturables pour ${quota} inclus. Vous êtes dans la marge de tolérance (jusqu'à ${hardLimit}) ; les employés en plus du quota sont facturés en supplément. Augmentez votre plafond ou passez à l'offre supérieure.`;
    case QUOTA_ALERT_LEVEL.BLOCKED:
      return `Limite atteinte : ${current} employés facturables (plafond ${hardLimit}, tolérance comprise, pour ${quota} inclus). Les ajouts et réactivations sont bloqués tant que vous n'avez pas augmenté votre plafond ou changé d'offre.`;
    default:
      return "";
  }
}

/**
 * Pic facturable d'un mois : le plus haut effectif constaté, effectif d'ouverture
 * (fin du mois précédent) compris. Supprimer des fiches en fin de mois ne le réduit pas.
 * @param {{ peak: number|null, openingCount: number, liveCount?: number|null }} input
 */
export function monthlyPeak({ peak, openingCount, liveCount = null }) {
  const values = [Number(peak) || 0, Number(openingCount) || 0];
  if (liveCount != null) values.push(Number(liveCount) || 0);
  return Math.max(...values);
}

/** Employés facturés en plus du quota pour le mois (sur le pic). */
export function overage(peak, limits) {
  if (limits.quota == null) return 0;
  return Math.max(0, peak - limits.quota);
}

/** Tranches d'effectif déclaré (inscription, fiche entreprise), bornes incluses. */
export const EMPLOYEE_COUNT_BANDS = [
  { value: "1-10", label: "1 à 10", min: 1, max: 10 },
  { value: "11-50", label: "11 à 50", min: 11, max: 50 },
  { value: "51-200", label: "51 à 200", min: 51, max: 200 },
  { value: "200+", label: "Plus de 200", min: 201, max: null },
];

export function findEmployeeCountBand(value) {
  const key = String(value || "").trim();
  return EMPLOYEE_COUNT_BANDS.find((band) => band.value === key) || null;
}

export function employeeCountBandLabel(value) {
  return findEmployeeCountBand(value)?.label || String(value || "").trim();
}

/** Tranche correspondant à un nombre d'employés (null si aucun employé). */
export function employeeCountBandFor(count) {
  const n = Number(count) || 0;
  if (n <= 0) return null;
  return EMPLOYEE_COUNT_BANDS.find((band) => n >= band.min && (band.max == null || n <= band.max)) || null;
}
