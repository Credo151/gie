import React from "react";

function StatIcon({ children }) {
  return (
    <svg className="crm-detail-stat-svg" width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden>
      {children}
    </svg>
  );
}

export function IconRhStatSalaire() {
  return (
    <StatIcon>
      <rect x="6" y="10" width="28" height="18" rx="4" fill="#BFDBFE" stroke="var(--brand-primary, #2563EB)" strokeWidth="1.2" />
      <path d="M12 18h16M12 22h10" stroke="var(--Couleurs-Primaire-950, #1E3A8A)" strokeWidth="1.5" strokeLinecap="round" />
    </StatIcon>
  );
}

export function IconRhStatEmbauche() {
  return (
    <StatIcon>
      <rect x="8" y="6" width="24" height="28" rx="4" fill="#EFF6FF" stroke="#C49552" strokeWidth="1.2" />
      <path d="M14 4v4M26 4v4M8 14h24" stroke="var(--brand-primary, #2563EB)" strokeWidth="1.5" strokeLinecap="round" />
      <rect x="16" y="20" width="8" height="6" rx="1" fill="#BFDBFE" />
    </StatIcon>
  );
}

export function IconRhStatDept() {
  return (
    <StatIcon>
      <path d="M8 32V14l12-6 12 6v18" stroke="var(--brand-primary, #2563EB)" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M16 32v-10h8v10" fill="#BFDBFE" stroke="var(--Couleurs-Primaire-950, #1E3A8A)" strokeWidth="1.2" />
    </StatIcon>
  );
}

export function IconRhStatContrat() {
  return (
    <StatIcon>
      <rect x="10" y="6" width="20" height="28" rx="3" fill="#fff" stroke="var(--brand-primary, #2563EB)" strokeWidth="1.5" />
      <path d="M15 14h10M15 18h10M15 22h6" stroke="#C49552" strokeWidth="1.3" strokeLinecap="round" />
    </StatIcon>
  );
}
