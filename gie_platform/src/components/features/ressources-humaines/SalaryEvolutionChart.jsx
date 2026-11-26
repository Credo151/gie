import React, { useMemo, useState } from "react";
import { formatMontantDevise } from "../../../utils/salaryDisplay";

/**
 * Graphe interactif d'évolution de salaire (hover + axe Y + ligne or).
 */
export default function SalaryEvolutionChart({
  points = [],
  devise = "FCFA",
}) {
  const [activeIndex, setActiveIndex] = useState(null);

  const chart = useMemo(() => {
    const w = 560;
    const h = 240;
    const pad = { t: 28, r: 20, b: 40, l: 52 };
    const values = points.map((p) => Number(p.value) || 0);
    const dataMax = Math.max(0, ...values);
    const max = dataMax <= 0 ? 100 : dataMax * 1.15;
    const min = 0;
    const innerW = w - pad.l - pad.r;
    const innerH = h - pad.t - pad.b;

    const coords = points.map((p, i) => {
      const x =
        pad.l + (points.length <= 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
      const y =
        pad.t + innerH - ((Number(p.value) || 0) - min) / Math.max(max - min, 1) * innerH;
      return { ...p, x, y, index: i };
    });

    const path = coords
      .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(" ");

    const area =
      coords.length > 0
        ? `${path} L ${coords[coords.length - 1].x.toFixed(1)} ${(pad.t + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(pad.t + innerH).toFixed(1)} Z`
        : "";

    const ticks = 4;
    const yTicks = Array.from({ length: ticks + 1 }, (_, i) => {
      const ratio = i / ticks;
      const value = max - ratio * (max - min);
      const y = pad.t + ratio * innerH;
      return { value, y };
    });

    return { w, h, pad, coords, path, area, yTicks, innerH, max };
  }, [points]);

  const hoverIndex =
    activeIndex != null
      ? activeIndex
      : points.some((p) => p.value > 0)
        ? points.reduce(
            (best, p, i, arr) => (p.value >= (arr[best]?.value || 0) ? i : best),
            0,
          )
        : Math.max(0, points.length - 1);

  const focus = chart.coords[hoverIndex];

  return (
    <div
      className="rh-salary-chart"
      onMouseLeave={() => setActiveIndex(null)}
    >
      <svg
        className="rh-salary-chart__svg"
        viewBox={`0 0 ${chart.w} ${chart.h}`}
        role="img"
        aria-label="Évolution de salaire"
      >
        <defs>
          <linearGradient id="rh-salary-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#93C5FD" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {chart.yTicks.map((tick) => (
          <g key={`yt-${tick.y}`}>
            <line
              x1={chart.pad.l}
              y1={tick.y}
              x2={chart.w - chart.pad.r}
              y2={tick.y}
              className="rh-salary-chart__grid"
            />
            <text
              x={chart.pad.l - 8}
              y={tick.y + 3}
              textAnchor="end"
              className="rh-salary-chart__y-label"
            >
              {Math.round(tick.value).toLocaleString("fr-FR")}
            </text>
          </g>
        ))}

        {chart.area ? (
          <path d={chart.area} fill="url(#rh-salary-area)" />
        ) : null}

        {chart.path ? (
          <path
            d={chart.path}
            fill="none"
            stroke="#93C5FD"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ) : null}

        {focus ? (
          <line
            x1={focus.x}
            y1={chart.pad.t}
            x2={focus.x}
            y2={chart.pad.t + chart.innerH}
            className="rh-salary-chart__guide"
          />
        ) : null}

        {chart.coords.map((c) => (
          <g key={c.label + c.annee}>
            <circle
              cx={c.x}
              cy={c.y}
              r={hoverIndex === c.index ? 6 : 4.5}
              className={`rh-salary-chart__dot${
                hoverIndex === c.index ? " is-active" : ""
              }`}
            />
            <rect
              x={c.x - 18}
              y={chart.pad.t}
              width="36"
              height={chart.innerH}
              fill="transparent"
              className="rh-salary-chart__hit"
              onMouseEnter={() => setActiveIndex(c.index)}
              onFocus={() => setActiveIndex(c.index)}
            />
            <text
              x={c.x}
              y={chart.h - 12}
              textAnchor="middle"
              className="rh-salary-chart__x-label"
            >
              {c.label}
            </text>
          </g>
        ))}
      </svg>

      {focus ? (
        <div
          className="rh-salary-chart__tooltip"
          style={{
            left: `clamp(8px, ${(focus.x / chart.w) * 100}%, calc(100% - 168px))`,
            top: `clamp(4px, ${(focus.y / chart.h) * 100 - 8}%, 58%)`,
          }}
        >
          <span className="rh-salary-chart__tooltip-month">
            <i aria-hidden="true" />
            {focus.fullLabel || focus.label}
          </span>
          <strong>{formatMontantDevise(focus.value, devise)}</strong>
        </div>
      ) : null}
    </div>
  );
}
