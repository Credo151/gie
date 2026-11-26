import React from "react";

/** Icône hiérarchie — « Voir la hiérarchie complète » (détail département). */
export function IconRhDeptHierarchy() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      aria-hidden
    >
      <circle cx="9" cy="3.5" r="2" stroke="var(--Couleurs-Primaire-950, #1E3A8A)" strokeWidth="1.3" />
      <circle cx="4" cy="14" r="2" stroke="var(--Couleurs-Primaire-950, #1E3A8A)" strokeWidth="1.3" />
      <circle cx="14" cy="14" r="2" stroke="var(--Couleurs-Primaire-950, #1E3A8A)" strokeWidth="1.3" />
      <path d="M9 5.5V9M9 9H4M9 9H14M4 9V12M14 9V12" stroke="var(--Couleurs-Primaire-950, #1E3A8A)" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}
