import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import "../../styles/rh-form-controls.css";

const WEEKDAYS = ["L", "M", "M", "J", "V", "S", "D"];
const MONTHS_FR = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

function pad2(n) {
  return String(n).padStart(2, "0");
}

function toIso(year, month, day) {
  return `${year}-${pad2(month + 1)}-${pad2(day)}`;
}

function parseIso(iso) {
  if (!iso) return null;
  const [y, m, d] = String(iso).split("-").map(Number);
  if (!y || !m || !d) return null;
  const date = new Date(y, m - 1, d);
  if (Number.isNaN(date.getTime())) return null;
  return { year: y, month: m - 1, day: d };
}

function formatDisplay(iso) {
  const p = parseIso(iso);
  if (!p) return "";
  return `${pad2(p.day)}/${pad2(p.month + 1)}/${p.year}`;
}

function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

function mondayBasedWeekday(year, month, day) {
  const w = new Date(year, month, day).getDay();
  return (w + 6) % 7;
}

function buildCalendarGrid(viewYear, viewMonth) {
  const firstWeekday = mondayBasedWeekday(viewYear, viewMonth, 1);
  const totalDays = daysInMonth(viewYear, viewMonth);
  const prevMonthDays = daysInMonth(viewYear, viewMonth - 1);
  const cells = [];

  for (let i = firstWeekday - 1; i >= 0; i -= 1) {
    cells.push({
      day: prevMonthDays - i,
      month: viewMonth - 1,
      year: viewYear,
      outside: true,
    });
  }
  for (let d = 1; d <= totalDays; d += 1) {
    cells.push({ day: d, month: viewMonth, year: viewYear, outside: false });
  }
  let next = 1;
  while (cells.length % 7 !== 0) {
    cells.push({ day: next, month: viewMonth + 1, year: viewYear, outside: true });
    next += 1;
  }
  return cells;
}

function IconCalendar() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
      <rect x="2.5" y="3.5" width="13" height="12" rx="2" stroke="var(--brand-primary, #2563EB)" strokeWidth="1.3" />
      <path d="M2.5 7H15.5" stroke="var(--brand-primary, #2563EB)" strokeWidth="1.3" />
      <path d="M6 2V5" stroke="var(--brand-primary, #2563EB)" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M12 2V5" stroke="var(--brand-primary, #2563EB)" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Sélecteur de date personnalisé (remplace input type="date" natif).
 */
export default function RhDatePicker({
  id: idProp,
  value = "",
  onChange,
  placeholder = "jj/mm/aaaa",
  required = false,
  disabled = false,
  className = "",
}) {
  const autoId = useId();
  const id = idProp || autoId;
  const rootRef = useRef(null);
  const parsed = parseIso(value);
  const today = new Date();
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(parsed?.year ?? today.getFullYear());
  const [viewMonth, setViewMonth] = useState(parsed?.month ?? today.getMonth());

  useEffect(() => {
    const p = parseIso(value);
    if (p) {
      setViewYear(p.year);
      setViewMonth(p.month);
    }
  }, [value]);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const grid = useMemo(() => buildCalendarGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const shiftMonth = (delta) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const pickDay = (cell) => {
    const d = new Date(cell.year, cell.month, cell.day);
    onChange?.(toIso(d.getFullYear(), d.getMonth(), d.getDate()));
    setOpen(false);
  };

  const clear = () => {
    onChange?.("");
    setOpen(false);
  };

  const pickToday = () => {
    const iso = toIso(today.getFullYear(), today.getMonth(), today.getDate());
    onChange?.(iso);
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setOpen(false);
  };

  const display = formatDisplay(value);

  return (
    <div
      ref={rootRef}
      className={`rh-datepicker ${open ? "rh-datepicker--open" : ""} ${disabled ? "rh-datepicker--disabled" : ""} ${className}`.trim()}
    >
      <button
        id={id}
        type="button"
        className="rh-datepicker__trigger"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((v) => !v)}
      >
        <span className={display ? "rh-datepicker__value" : "rh-datepicker__placeholder"}>
          {display || placeholder}
        </span>
        <span className="rh-datepicker__icon" aria-hidden>
          <IconCalendar />
        </span>
      </button>

      {open ? (
        <div className="rh-datepicker__panel" role="dialog" aria-label="Choisir une date">
          <div className="rh-datepicker__nav">
            <button type="button" className="rh-datepicker__month-btn" aria-label="Mois précédent" onClick={() => shiftMonth(-1)}>
              ↑
            </button>
            <span className="rh-datepicker__month-label">
              {MONTHS_FR[viewMonth]} {viewYear}
            </span>
            <button type="button" className="rh-datepicker__month-btn" aria-label="Mois suivant" onClick={() => shiftMonth(1)}>
              ↓
            </button>
          </div>

          <div className="rh-datepicker__weekdays">
            {WEEKDAYS.map((w) => (
              <span key={w} className="rh-datepicker__weekday">
                {w}
              </span>
            ))}
          </div>

          <div className="rh-datepicker__grid">
            {grid.map((cell) => {
              const d = new Date(cell.year, cell.month, cell.day);
              const iso = toIso(d.getFullYear(), d.getMonth(), d.getDate());
              const isSelected = value === iso;
              const isToday =
                !cell.outside &&
                d.getDate() === today.getDate() &&
                d.getMonth() === today.getMonth() &&
                d.getFullYear() === today.getFullYear();
              return (
                <button
                  key={`${iso}-${cell.outside ? "o" : "c"}`}
                  type="button"
                  className={[
                    "rh-datepicker__day",
                    cell.outside ? "rh-datepicker__day--outside" : "",
                    isSelected ? "rh-datepicker__day--selected" : "",
                    isToday ? "rh-datepicker__day--today" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pickDay(cell)}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="rh-datepicker__footer">
            <button type="button" className="rh-datepicker__footer-btn" onClick={clear}>
              Effacer
            </button>
            <button type="button" className="rh-datepicker__footer-btn" onClick={pickToday}>
              Aujourd&apos;hui
            </button>
          </div>
        </div>
      ) : null}

      {required ? (
        <input
          type="text"
          className="rh-control-validator"
          value={value}
          onChange={() => {}}
          required
          tabIndex={-1}
          aria-hidden
        />
      ) : null}
    </div>
  );
}
