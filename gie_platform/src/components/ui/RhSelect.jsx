import React, { useEffect, useId, useRef, useState } from "react";
import { IconChevronDown } from "../features/projects/icons/ProjectUiIcons";
import "../../styles/rh-form-controls.css";

/**
 * Liste déroulante personnalisée (remplace le <select> natif).
 * @param {{ value: string, label: string }[]} options
 */
export default function RhSelect({
  id: idProp,
  value = "",
  onChange,
  options = [],
  placeholder = "Sélectionner",
  required = false,
  disabled = false,
  className = "",
}) {
  const autoId = useId();
  const id = idProp || autoId;
  const rootRef = useRef(null);
  const [open, setOpen] = useState(false);

  const selected = options.find((o) => String(o.value) === String(value));
  const display = selected?.label || placeholder;

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const pick = (next) => {
    onChange?.(next);
    setOpen(false);
  };

  return (
    <div
      ref={rootRef}
      className={`rh-select ${open ? "rh-select--open" : ""} ${disabled ? "rh-select--disabled" : ""} ${className}`.trim()}
    >
      <button
        id={id}
        type="button"
        className="rh-select__trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((v) => !v)}
      >
        <span className={selected ? "rh-select__value" : "rh-select__placeholder"}>{display}</span>
        <span className="rh-select__chevron" aria-hidden>
          <IconChevronDown />
        </span>
      </button>

      {open ? (
        <ul className="rh-select__menu" role="listbox" aria-labelledby={id}>
          {options.map((opt) => {
            const isSelected = String(opt.value) === String(value);
            return (
              <li key={opt.value || "__empty"} role="none">
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`rh-select__option${isSelected ? " rh-select__option--selected" : ""}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(opt.value)}
                >
                  {isSelected ? (
                    <span className="rh-select__check" aria-hidden>
                      ✓
                    </span>
                  ) : (
                    <span className="rh-select__check rh-select__check--empty" aria-hidden />
                  )}
                  <span>{opt.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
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
