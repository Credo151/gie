import React from "react";

function StatIcon({ children }) {
  return (
    <svg className="crm-detail-stat-svg" width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden>
      {children}
    </svg>
  );
}

export function IconRhDeptStatEmployes() {
  return (
    <StatIcon>
      <circle cx="14" cy="14" r="5" fill="#F9DC85" stroke="#EE9112" strokeWidth="1.2" />
      <circle cx="26" cy="14" r="5" fill="#F9DC85" stroke="#EE9112" strokeWidth="1.2" />
      <path
        d="M6 30c0-4 3.5-7 8-7s8 3 8 7M18 30c0-4 3.5-7 8-7s8 3 8 7"
        stroke="#431805"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </StatIcon>
  );
}

export function IconRhDeptStatMasse() {
  return (
    <StatIcon>
      <rect x="6" y="10" width="28" height="18" rx="4" fill="#F9DC85" stroke="#EE9112" strokeWidth="1.2" />
      <path d="M12 18h16M12 22h10" stroke="#431805" strokeWidth="1.5" strokeLinecap="round" />
    </StatIcon>
  );
}

export function IconRhDeptStatResponsable() {
  return (
    <StatIcon>
      <circle cx="20" cy="14" r="6" fill="#F9DC85" stroke="#EE9112" strokeWidth="1.2" />
      <path
        d="M8 32c0-5 5.5-8 12-8s12 3 12 8"
        stroke="#431805"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </StatIcon>
  );
}

export function IconRhDeptStatBudget() {
  return (
    <StatIcon>
      <path
        d="M10 28V16l10-6 10 6v12"
        stroke="#EE9112"
        strokeWidth="1.5"
        strokeLinejoin="round"
        fill="#F9DC85"
        fillOpacity="0.35"
      />
      <path d="M16 28v-8h8v8" stroke="#431805" strokeWidth="1.4" strokeLinejoin="round" />
    </StatIcon>
  );
}
