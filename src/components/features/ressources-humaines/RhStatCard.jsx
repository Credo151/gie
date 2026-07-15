import React from "react";
import { IconRhArrow } from "./RhDashboardIcons";

export default function RhStatCard({
  title,
  value,
  subtitle,
  Icon,
  showArrow = false,
  onClick,
}) {
  const Wrapper = onClick ? "button" : "div";

  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      className={`rh-stat-card${onClick ? " rh-stat-card--clickable" : ""}`}
      onClick={onClick}
    >
      {Icon ? (
        <div className="rh-stat-card__icon" aria-hidden>
          <Icon />
        </div>
      ) : null}
      <div className="rh-stat-card__content">
        <h3 className="rh-stat-card__title">{title}</h3>
        <p className="rh-stat-card__value">{value}</p>
        <p className="rh-stat-card__subtitle">{subtitle}</p>
      </div>
      {showArrow ? (
        <span className="rh-stat-card__arrow" aria-hidden>
          <IconRhArrow />
        </span>
      ) : null}
    </Wrapper>
  );
}
