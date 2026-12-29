import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** Libellé « pays · filiale » : ellipsis sur le pays, filiale prioritaire. */
function ScopeLabel({ option, fallback = "" }) {
  if (option?.leading && option?.trailing) {
    const full = `${option.leading} · ${option.trailing}`;
    return (
      <span className="scope-dropdown__label-split" title={full}>
        <span className="scope-dropdown__label-leading">{option.leading}</span>
        <span className="scope-dropdown__label-sep" aria-hidden>
          ·
        </span>
        <span className="scope-dropdown__label-trailing">{option.trailing}</span>
      </span>
    );
  }
  return option?.label || fallback;
}

/**
 * Liste déroulante compacte (topbar / périmètre) — remplace le <select> natif.
 * @param {{ value: string, label: string, leading?: string, trailing?: string }[]} options
 */
export default function ScopeDropdown({
  value = "",
  onChange,
  options = [],
  placeholder = "Sélectionner",
  displayLabel = "",
  disabled = false,
  tone = "groupe",
  "aria-label": ariaLabel,
  className,
  hiddenClassName,
}) {
  const id = useId();
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 0 });

  const selected = options.find((o) => String(o.value) === String(value));
  const displayTitle = displayLabel || selected?.label || placeholder;

  const reposition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const br = el.getBoundingClientRect();
    const menuW = Math.max(br.width, tone === "filiale" ? 320 : 200);
    let left = br.left;
    if (left + menuW > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - menuW - 8);
    }
    let top = br.bottom + 6;
    const estimatedH = Math.min(options.length * 36 + 12, 280);
    if (top + estimatedH > window.innerHeight - 8) {
      top = Math.max(8, br.top - estimatedH - 6);
    }
    setPos({ top, left, width: menuW });
  };

  useLayoutEffect(() => {
    if (!open) return undefined;
    reposition();
    const onScroll = () => reposition();
    window.addEventListener("resize", onScroll);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (rootRef.current?.contains(e.target)) return;
      if (menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = (next) => {
    onChange?.(next);
    setOpen(false);
  };

  const menu = open
    ? createPortal(
        <ul
          ref={menuRef}
          id={`${id}-listbox`}
          role="listbox"
          aria-labelledby={id}
          className={cn(
            "scope-dropdown__menu",
            tone === "filiale" && "scope-dropdown__menu--filiale",
          )}
          style={{
            top: pos.top,
            left: pos.left,
            minWidth: Math.min(
              Math.max(pos.width, tone === "filiale" ? 320 : 0),
              window.innerWidth - 16,
            ),
            width: "max-content",
            maxWidth: Math.min(tone === "filiale" ? 440 : 320, window.innerWidth - 16),
          }}
        >
          {options.length === 0 ? (
            <li className="scope-dropdown__empty" role="presentation">
              {placeholder}
            </li>
          ) : (
            options.map((opt) => {
              const isSelected = String(opt.value) === String(value);
              return (
                <li key={opt.value || "__empty"} role="none">
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={cn(
                      "scope-dropdown__option",
                      isSelected && "scope-dropdown__option--selected",
                    )}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pick(opt.value)}
                    title={opt.label}
                  >
                    <span
                      className={cn(
                        "scope-dropdown__check",
                        !isSelected && "scope-dropdown__check--empty",
                      )}
                      aria-hidden
                    >
                      {isSelected ? <Check className="size-3.5" strokeWidth={2.5} /> : null}
                    </span>
                    <span className="scope-dropdown__option-label">
                      <ScopeLabel option={opt} />
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>,
        document.body,
      )
    : null;

  return (
    <div
      ref={rootRef}
      className={cn(
        "scope-dropdown",
        open && "scope-dropdown--open",
        disabled && "scope-dropdown--disabled",
        tone === "filiale" && "scope-dropdown--filiale",
        hiddenClassName,
        className,
      )}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className="scope-dropdown__trigger"
        disabled={disabled}
        aria-label={ariaLabel || placeholder}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-listbox` : undefined}
        title={displayTitle}
        onClick={() => !disabled && setOpen((v) => !v)}
      >
        <span
          className={cn(
            "scope-dropdown__value",
            !displayLabel && !selected && "scope-dropdown__value--placeholder",
          )}
        >
          {displayLabel || <ScopeLabel option={selected} fallback={placeholder} />}
        </span>
        <ChevronDown
          className={cn(
            "scope-dropdown__chevron size-3.5 shrink-0",
            open && "scope-dropdown__chevron--open",
          )}
          aria-hidden
        />
      </button>
      {menu}
    </div>
  );
}
