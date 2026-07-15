import React from "react";

function IconSent() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <rect x="3" y="2" width="10" height="12" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M5.5 5.5H10.5M5.5 8H10.5M5.5 10.5H8.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function IconReview() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M8 5V8L10 9.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function IconApproved() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M5.5 8.2L7.2 10L10.8 6.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconRejected() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M6 6L10 10M10 6L6 10" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

const ICONS = {
  sent: IconSent,
  review: IconReview,
  approved: IconApproved,
  rejected: IconRejected,
};

export default function CongeDetailTimeline({ events = [] }) {
  return (
    <aside className="rh-conge-detail-timeline" aria-label="Chronologie">
      <h2 className="rh-conge-detail-timeline__title">Chronologie</h2>
      <ol className="rh-conge-detail-timeline__list">
        {events.map((evt, idx) => {
          const Icon = ICONS[evt.type] || IconSent;
          const isLast = idx === events.length - 1;
          return (
            <li key={`${evt.etape}-${idx}`} className="rh-conge-detail-timeline__item">
              <div className="rh-conge-detail-timeline__track">
                <span className="rh-conge-detail-timeline__dot">
                  <Icon />
                </span>
                {!isLast ? <span className="rh-conge-detail-timeline__line" aria-hidden /> : null}
              </div>
              <div className="rh-conge-detail-timeline__content">
                <div className="rh-conge-detail-timeline__row">
                  <span className="rh-conge-detail-timeline__etape">{evt.etape}</span>
                  <time className="rh-conge-detail-timeline__date">{evt.date}</time>
                </div>
                <span className="rh-conge-detail-timeline__par">{evt.par}</span>
              </div>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
