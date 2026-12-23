import React, { useEffect, useState } from "react";
import PricingCards, { BillingToggle } from "./PricingCards";
import { BILLING_MONTHLY } from "./pricingBilling";
import { getPublishedPricingPlans } from "../../../services/pricingPlansService";

/**
 * Offres publiées par le super-admin, avec le sélecteur Mensuel / Annuel.
 * `emptyFallback` : rendu quand aucune offre n'est publiée (rien par défaut).
 */
export default function PricingSection({ emptyFallback = null, onLoaded }) {
  const [plans, setPlans] = useState(null);
  const [billing, setBilling] = useState(BILLING_MONTHLY);

  useEffect(() => {
    let cancelled = false;
    getPublishedPricingPlans()
      .catch(() => [])
      .then((list) => {
        if (cancelled) return;
        setPlans(list);
        onLoaded?.(list);
      });
    return () => {
      cancelled = true;
    };
  }, [onLoaded]);

  if (plans == null) {
    return <p className="m-0 py-10 text-center text-sm text-[#687985]">Chargement des offres…</p>;
  }
  if (plans.length === 0) return emptyFallback;

  return (
    <div className="flex flex-col items-center gap-6">
      <BillingToggle billing={billing} onChange={setBilling} plans={plans} />
      <PricingCards plans={plans} billing={billing} className="w-full" />
    </div>
  );
}
