import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { REGISTER } from "../../../constants/routes";
import {
  BILLING_MONTHLY,
  BILLING_YEARLY,
  formatAmount,
  hasYearlyPricing,
  resolvePrice,
  yearlySavingPct,
} from "./pricingBilling";
import "./pricingCards.css";

const MAX_TILT_DEG = 5;

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** Fait défiler un montant vers sa nouvelle valeur (changement Mensuel / Annuel). */
function useAnimatedNumber(target, duration = 600) {
  const [value, setValue] = useState(target);
  const fromRef = useRef(target);

  useEffect(() => {
    if (target == null) {
      fromRef.current = target;
      setValue(target);
      return undefined;
    }
    const from = fromRef.current;
    if (from == null || from === target || prefersReducedMotion()) {
      fromRef.current = target;
      setValue(target);
      return undefined;
    }
    let frame;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      const next = from + (target - from) * eased;
      fromRef.current = next;
      setValue(t < 1 ? Math.round(next) : target);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    // requestAnimationFrame est suspendu dans un onglet masqué : on garantit la valeur finale.
    const settle = setTimeout(() => {
      cancelAnimationFrame(frame);
      fromRef.current = target;
      setValue(target);
    }, duration + 100);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
    };
  }, [target, duration]);

  return value;
}

/** Sélecteur Mensuel / Annuel, affiché seulement si une offre a un prix annuel. */
export function BillingToggle({ billing, onChange, plans }) {
  const buttonRefs = useRef({});
  const [pill, setPill] = useState(null);
  const visible = hasYearlyPricing(plans);
  const maxSaving = Math.max(0, ...plans.map(yearlySavingPct));
  const options = [
    { value: BILLING_MONTHLY, label: "Mensuel" },
    { value: BILLING_YEARLY, label: maxSaving ? `Annuel (jusqu'à −${maxSaving} %)` : "Annuel" },
  ];

  useLayoutEffect(() => {
    const node = buttonRefs.current[billing];
    if (node) setPill({ left: node.offsetLeft, width: node.offsetWidth });
  }, [billing, maxSaving, visible]);

  if (!visible) return null;
  return (
    <div
      role="radiogroup"
      aria-label="Période de facturation"
      className="relative inline-flex rounded-full border border-[#C5D6DE] bg-white p-1 shadow-sm"
    >
      {pill ? (
        <span
          aria-hidden
          className="pc-toggle-pill absolute top-1 bottom-1 rounded-full bg-[#263746] shadow-[0_6px_16px_-8px_rgba(38,55,70,0.8)]"
          style={{ left: pill.left, width: pill.width }}
        />
      ) : null}
      {options.map((option) => {
        const active = billing === option.value;
        return (
          <button
            key={option.value}
            ref={(node) => {
              buttonRefs.current[option.value] = node;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative z-[1] cursor-pointer rounded-full !border-0 !bg-transparent !px-4 !py-1.5 text-[13px] font-semibold transition-colors duration-300",
              active ? "!text-white" : "!text-[#4A5A66] hover:!text-[#263746]",
              !pill && active && "!bg-[#263746]",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function PlanCta({ plan, preview }) {
  const label = plan.ctaLabel || "Commencer";
  const className = cn(
    "pc-cta mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-md text-[14px] font-semibold no-underline",
    plan.highlighted
      ? "bg-[#557C91] !text-white hover:bg-[#446578] hover:shadow-[0_10px_24px_-12px_rgba(85,124,145,0.9)]"
      : "border border-[#C5D6DE] bg-white !text-[#263746] hover:border-[#557C91] hover:bg-[#F3F7F9]",
  );
  const content = (
    <>
      {label}
      <ArrowRight size={16} className="pc-cta-arrow" aria-hidden />
    </>
  );
  if (preview) {
    return (
      <span className={className} aria-disabled="true">
        {content}
      </span>
    );
  }
  const url = plan.ctaUrl || REGISTER;
  if (/^(https?:|mailto:)/i.test(url)) {
    return (
      <a className={className} href={url} target={url.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
        {content}
      </a>
    );
  }
  return (
    <Link className={className} to={url}>
      {content}
    </Link>
  );
}

function PlanPrice({ plan, billing }) {
  const price = resolvePrice(plan, billing);
  const amount = useAnimatedNumber(price?.amount ?? null);
  const saving = billing === BILLING_YEARLY && plan.priceYearly != null ? yearlySavingPct(plan) : 0;

  return (
    <div className="mt-5">
      {price ? (
        <>
          {plan.priceLabel ? (
            <span className="block text-[12px] font-semibold text-[#687985]">{plan.priceLabel}</span>
          ) : null}
          <span className="flex flex-wrap items-baseline gap-x-1.5">
            <strong className="text-[30px] leading-tight font-extrabold text-[#1A2630] tabular-nums">
              {formatAmount(amount ?? price.amount, plan.currency)}
            </strong>
            <span key={price.period} className="pc-price text-[14px] font-medium text-[#687985]">
              {price.period}
            </span>
          </span>
        </>
      ) : (
        <strong className="block text-[30px] leading-tight font-extrabold text-[#1A2630]">
          {plan.priceLabel || "Sur devis"}
        </strong>
      )}
      <span className="mt-1 flex min-h-[20px] flex-wrap items-center gap-2 text-[12px] text-[#687985]">
        {plan.priceCaption ? <span>{plan.priceCaption}</span> : null}
        {saving ? (
          <span key={billing} className="pc-price rounded-full bg-[#E7F5EC] px-2 py-0.5 font-semibold text-[#15803D]">
            −{saving} %
          </span>
        ) : null}
      </span>
    </div>
  );
}

function PlanCard({ plan, billing, preview, index }) {
  const cardRef = useRef(null);

  const handlePointerMove = useCallback((event) => {
    const card = cardRef.current;
    if (!card || event.pointerType !== "mouse") return;
    const rect = card.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    card.style.setProperty("--pc-mx", `${x * 100}%`);
    card.style.setProperty("--pc-my", `${y * 100}%`);
    card.style.setProperty("--pc-ry", `${(x - 0.5) * MAX_TILT_DEG * 2}deg`);
    card.style.setProperty("--pc-rx", `${(0.5 - y) * MAX_TILT_DEG * 2}deg`);
  }, []);

  const handlePointerLeave = useCallback(() => {
    const card = cardRef.current;
    if (!card) return;
    card.style.setProperty("--pc-rx", "0deg");
    card.style.setProperty("--pc-ry", "0deg");
  }, []);

  return (
    <div className="pc-card-wrap" style={{ "--pc-i": index }}>
      <article
        ref={cardRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className={cn(
          "pc-card flex min-w-0 flex-col rounded-xl border bg-white p-6 text-left",
          plan.highlighted
            ? "pc-card--highlight border-[#557C91] shadow-[0_18px_40px_-18px_rgba(38,55,70,0.45)]"
            : "border-[#DCE8ED]",
        )}
      >
        {plan.badge ? (
          <span
            className={cn(
              "pc-badge absolute -top-3 left-6 rounded-full px-3 py-1 text-[11px] font-bold tracking-wide uppercase",
              plan.highlighted
                ? "bg-[#557C91] text-white shadow-[0_6px_14px_-6px_rgba(85,124,145,0.9)]"
                : "bg-[#DCE8ED] text-[#263746]",
            )}
          >
            {plan.badge}
          </span>
        ) : null}

        <h3 className="m-0 text-[20px] font-bold text-[#1A2630]">{plan.name}</h3>
        {plan.tagline ? (
          <p className="m-0 mt-1.5 min-h-[40px] text-[14px] leading-snug text-[#4A5A66]">{plan.tagline}</p>
        ) : null}

        <PlanPrice plan={plan} billing={billing} />

        {plan.maxEmployees ? (
          <p className="m-0 mt-4 inline-flex items-center gap-2 rounded-md bg-[#F3F5F5] px-3 py-2 text-[13px] font-semibold text-[#263746]">
            <Users size={15} aria-hidden />
            Jusqu'à {new Intl.NumberFormat("fr-FR").format(plan.maxEmployees)} employés
          </p>
        ) : null}

        {plan.features?.length ? (
          <ul className="m-0 mt-5 flex list-none flex-col gap-2.5 p-0">
            {plan.features.map((feature, featureIndex) => (
              <li
                key={`${feature}-${featureIndex}`}
                className="pc-feature flex items-start gap-2 text-[14px] text-[#263746]"
                style={{ "--pc-i": index, "--pc-f": featureIndex }}
              >
                <span className="pc-feature-check mt-0.5 inline-flex size-[18px] shrink-0 items-center justify-center rounded-full bg-[#E3ECF0] text-[#557C91]">
                  <Check size={12} strokeWidth={3} aria-hidden />
                </span>
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="mt-auto">
          <PlanCta plan={plan} preview={preview} />
        </div>
      </article>
    </div>
  );
}

/**
 * Cartes d'offres (page publique, page d'accueil et aperçu super-admin).
 * `preview` désactive les liens des boutons.
 */
export default function PricingCards({ plans, billing = BILLING_MONTHLY, preview = false, className }) {
  if (!plans?.length) return null;
  return (
    <div
      className={cn(
        "pc-grid grid items-stretch gap-6 pt-3 sm:grid-cols-2",
        plans.length >= 4 ? "lg:grid-cols-3 2xl:grid-cols-4" : plans.length === 3 ? "lg:grid-cols-3" : "",
        plans.length === 1 && "mx-auto max-w-[400px] sm:grid-cols-1",
        className,
      )}
    >
      {plans.map((plan, index) => (
        <PlanCard key={plan.id ?? plan.name} plan={plan} billing={billing} preview={preview} index={index} />
      ))}
    </div>
  );
}
