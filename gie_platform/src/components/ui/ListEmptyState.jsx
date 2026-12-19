function EmptyIcon({ name }) {
  const common = {
    width: 28,
    height: 28,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };
  if (name === "tag") {
    return (
      <svg {...common}>
        <path d="M20 13.5 12.5 21a2 2 0 0 1-2.8 0L3 14.3V4h10.3L20 10.7a2 2 0 0 1 0 2.8Z" />
        <circle cx="7.5" cy="7.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (name === "warehouse") {
    return (
      <svg {...common}>
        <path d="M3 10.5 12 4l9 6.5" />
        <path d="M5 10v9h14v-9" />
        <path d="M9 19v-5h6v5" />
      </svg>
    );
  }
  if (name === "move") {
    return (
      <svg {...common}>
        <path d="M7 7h11l-3-3" />
        <path d="M18 7l-3 3" />
        <path d="M17 17H6l3 3" />
        <path d="M6 17l3-3" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M21 8.5 12 4 3 8.5 12 13l9-4.5Z" />
      <path d="M3 8.5V16l9 4.5 9-4.5V8.5" />
      <path d="M12 13v7.5" />
    </svg>
  );
}

export default function ListEmptyState({ title, hint, icon = "box" }) {
  return (
    <div className="gp-empty">
      <div className="gp-empty__icon">
        <EmptyIcon name={icon} />
      </div>
      <p className="gp-empty__title">{title}</p>
      {hint ? <p className="gp-empty__hint">{hint}</p> : null}
    </div>
  );
}
