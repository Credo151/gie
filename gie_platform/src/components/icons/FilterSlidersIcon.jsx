import React from "react";

/** Icône filtre (entonnoir + curseurs) — toggle filtres listes RH. */
export default function FilterSlidersIcon({ size = 22 }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      {/* Entonnoir */}
      <path
        d="M3.5 4.25h9.5L8.85 10.4v6.85L6.65 18.5v-8.1L3.5 4.25z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {/* Curseurs */}
      <path
        d="M14 6h7M14 12h7M14 18h7"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <circle cx="19.5" cy="6" r="1.45" fill="currentColor" />
      <circle cx="16" cy="12" r="1.45" fill="currentColor" />
      <circle cx="18.5" cy="18" r="1.45" fill="currentColor" />
    </svg>
  );
}
