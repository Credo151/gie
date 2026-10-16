import React from "react";
import "../../styles/components.css";

function IconHourglass() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M6 2h12M6 22h12" />
      <path d="M7 2v4a5 5 0 0 0 10 0V2" />
      <path d="M7 22v-4a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

export default function ComingSoonNotice({ title, children }) {
  return (
    <section className="coming-soon-notice" aria-live="polite">
      <span className="coming-soon-notice__icon">
        <IconHourglass />
      </span>
      <span className="coming-soon-notice__badge">Disponible bientôt</span>
      {title ? <h2 className="coming-soon-notice__title">{title}</h2> : null}
      {children ? <div className="coming-soon-notice__text">{children}</div> : null}
    </section>
  );
}
