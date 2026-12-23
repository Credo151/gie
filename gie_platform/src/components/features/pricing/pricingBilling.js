export const BILLING_MONTHLY = "monthly";
export const BILLING_YEARLY = "yearly";

export function formatAmount(amount, currency) {
  try {
    return new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: currency || "XOF",
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${new Intl.NumberFormat("fr-FR").format(amount)} ${currency || ""}`.trim();
  }
}

/** Montant affiché selon la période choisie (repli sur l'autre période si absente). */
export function resolvePrice(plan, billing) {
  const yearly = plan.priceYearly != null;
  const monthly = plan.priceMonthly != null;
  if (billing === BILLING_YEARLY && yearly) return { amount: plan.priceYearly, period: "/ an" };
  if (monthly) return { amount: plan.priceMonthly, period: "/ mois" };
  if (yearly) return { amount: plan.priceYearly, period: "/ an" };
  return null;
}

export function yearlySavingPct(plan) {
  if (plan.priceMonthly == null || plan.priceYearly == null || plan.priceMonthly <= 0) return 0;
  const pct = Math.round((1 - plan.priceYearly / (plan.priceMonthly * 12)) * 100);
  return pct > 0 ? pct : 0;
}

export function hasYearlyPricing(plans) {
  return plans.some((plan) => plan.priceYearly != null);
}
