import React from "react";

/** Liasses de billets — masse salariale */
export function IconRhPayroll() {
  return (
    <svg width="40" height="40" viewBox="0 0 48 48" fill="none" aria-hidden>
      <rect x="6" y="14" width="28" height="18" rx="3" fill="#4DBBA0" opacity="0.35" />
      <rect x="10" y="10" width="28" height="18" rx="3" fill="#4DBBA0" opacity="0.55" />
      <rect x="14" y="6" width="28" height="18" rx="3" fill="#0AB69F" />
      <rect x="18" y="11" width="8" height="2" rx="1" fill="#EFF6FF" opacity="0.9" />
      <rect x="18" y="15" width="12" height="2" rx="1" fill="#EFF6FF" opacity="0.7" />
      <rect x="18" y="19" width="10" height="2" rx="1" fill="#EFF6FF" opacity="0.7" />
      <circle cx="38" cy="32" r="8" fill="#91E6A9" />
      <path d="M35 32h6M38 29v6" stroke="#149084" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** Employés actifs */
export function IconRhEmployees() {
  return (
    <svg width="40" height="40" viewBox="0 0 48 48" fill="none" aria-hidden>
      <circle cx="18" cy="16" r="6" fill="#93C5FD" />
      <path
        d="M6 38c0-6.627 5.373-10 12-10s12 3.373 12 10"
        stroke="var(--brand-primary, #2563EB)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="32" cy="18" r="5" fill="#BFDBFE" />
      <path
        d="M26 38c0-5.523 4.477-8 8-8"
        stroke="var(--brand-primary, #2563EB)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="36" cy="14" r="4" fill="var(--brand-primary, #2563EB)" />
      <path
        d="M32 36c0-4.418 3.582-6 6-6"
        stroke="#C17D4F"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Avatar — demandes de congé */
export function IconRhLeave() {
  return (
    <svg width="40" height="40" viewBox="0 0 48 48" fill="none" aria-hidden>
      <circle cx="24" cy="24" r="22" fill="#E8F5E9" />
      <circle cx="24" cy="20" r="9" fill="#FFCEBF" />
      <path d="M10 40c2.5-6 7.5-9 14-9s11.5 3 14 9" fill="#4DBBA0" />
      <path d="M18 18c0-2 1.8-3.5 4-3.5s4 1.5 4 3.5" fill="var(--brand-primary, #2563EB)" opacity="0.15" />
      <ellipse cx="20" cy="19" rx="1" ry="1.2" fill="var(--Couleurs-Primaire-950, #1E3A8A)" />
      <ellipse cx="28" cy="19" rx="1" ry="1.2" fill="var(--Couleurs-Primaire-950, #1E3A8A)" />
      <path d="M22 23c1.5 1 3.5 1 5 0" stroke="var(--Couleurs-Primaire-950, #1E3A8A)" strokeWidth="1" strokeLinecap="round" />
    </svg>
  );
}

export function IconRhArrow() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M18.5625 6V15.75C18.5625 15.8992 18.5032 16.0423 18.3978 16.1477C18.2923 16.2532 18.1492 16.3125 18 16.3125C17.8508 16.3125 17.7077 16.2532 17.6023 16.1477C17.4968 16.0423 17.4375 15.8992 17.4375 15.75V7.3575L6.39751 18.3975C6.29088 18.4969 6.14984 18.551 6.00412 18.5484C5.85839 18.5458 5.71935 18.4868 5.61629 18.3837C5.51323 18.2807 5.4542 18.1416 5.45163 17.9959C5.44905 17.8502 5.50315 17.7091 5.60251 17.6025L16.6425 6.5625H8.25001C8.10082 6.5625 7.95775 6.50324 7.85226 6.39775C7.74677 6.29226 7.68751 6.14918 7.68751 6C7.68751 5.85082 7.74677 5.70774 7.85226 5.60225C7.95775 5.49676 8.10082 5.4375 8.25001 5.4375H18C18.1492 5.4375 18.2923 5.49676 18.3978 5.60225C18.5032 5.70774 18.5625 5.85082 18.5625 6Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Filiales du groupe */
export function IconRhGroup() {
  return (
    <svg width="40" height="40" viewBox="0 0 48 48" fill="none" aria-hidden>
      <rect x="8" y="22" width="14" height="16" rx="2" fill="#BFDBFE" />
      <rect x="26" y="14" width="14" height="24" rx="2" fill="var(--brand-primary, #2563EB)" />
      <rect x="17" y="10" width="14" height="28" rx="2" fill="#93C5FD" />
      <path d="M24 18v4M24 26v4" stroke="var(--brand-primary, #2563EB)" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** Comptes utilisateurs */
export function IconRhAccounts() {
  return (
    <svg width="40" height="40" viewBox="0 0 48 48" fill="none" aria-hidden>
      <circle cx="24" cy="18" r="8" fill="#4DBBA0" />
      <path d="M8 40c0-7 6.5-12 16-12s16 5 16 12" fill="#0AB69F" opacity="0.85" />
      <rect x="30" y="8" width="12" height="8" rx="2" fill="#91E6A9" />
      <path d="M33 12h6" stroke="#149084" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}
