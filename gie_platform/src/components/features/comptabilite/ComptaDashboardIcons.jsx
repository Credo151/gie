/** Icônes du tableau de bord comptabilité (alignées sur le style RH). */

export function IconTresorerie() {
  return (
    <svg viewBox="0 0 40 40" fill="none" aria-hidden>
      <rect x="6" y="12" width="28" height="18" rx="3" stroke="var(--brand-primary, #2563EB)" strokeWidth="2" />
      <path d="M6 18h28" stroke="var(--brand-primary, #2563EB)" strokeWidth="2" />
      <circle cx="20" cy="25" r="3" stroke="var(--brand-primary, #2563EB)" strokeWidth="2" />
    </svg>
  );
}

export function IconCreances() {
  return (
    <svg viewBox="0 0 40 40" fill="none" aria-hidden>
      <circle cx="15" cy="16" r="5" stroke="var(--brand-primary, #2563EB)" strokeWidth="2" />
      <path
        d="M7 30c1.5-5 5-7 8-7s6.5 2 8 7"
        stroke="var(--brand-primary, #2563EB)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M24 14h10M29 9v10" stroke="var(--brand-primary, #2563EB)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function IconDettes() {
  return (
    <svg viewBox="0 0 40 40" fill="none" aria-hidden>
      <path
        d="M12 28V14l8-6 8 6v14"
        stroke="var(--brand-primary, #2563EB)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M17 28v-8h6v8" stroke="var(--brand-primary, #2563EB)" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

export function IconCa() {
  return (
    <svg viewBox="0 0 40 40" fill="none" aria-hidden>
      <path
        d="M8 28l7-8 5 4 10-12"
        stroke="var(--brand-primary, #2563EB)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M24 12h6v6" stroke="var(--brand-primary, #2563EB)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function IconResultat() {
  return (
    <svg viewBox="0 0 40 40" fill="none" aria-hidden>
      <rect x="8" y="8" width="24" height="24" rx="3" stroke="var(--brand-primary, #2563EB)" strokeWidth="2" />
      <path d="M14 22h12M14 17h8M14 27h5" stroke="var(--brand-primary, #2563EB)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
