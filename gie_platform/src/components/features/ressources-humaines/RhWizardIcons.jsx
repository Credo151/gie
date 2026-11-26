import React from "react";

export function IconRhWizardUser() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
      <circle cx="10" cy="7" r="3.5" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M4 17c0-3.314 2.686-5 6-5s6 1.686 6 5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IconRhWizardCheck() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden className="rh-wizard-tab__check">
      <circle cx="9" cy="9" r="9" fill="#4DBBA0" />
      <path
        d="M5.5 9.2L7.8 11.5L12.5 6.5"
        stroke="#fff"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconRhDocUpload() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden>
      <rect x="5" y="3" width="18" height="22" rx="2" stroke="#C4B5A8" strokeWidth="1.5" />
      <path d="M9 10h10M9 14h7" stroke="#C4B5A8" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="20" cy="20" r="6" fill="#BFDBFE" stroke="var(--brand-primary, #2563EB)" strokeWidth="1.2" />
      <path d="M20 17v6M17 20h6" stroke="var(--Couleurs-Primaire-950, #1E3A8A)" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
