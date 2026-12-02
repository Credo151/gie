import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import { computeFloatingPanelPosition } from "../../../utils/floatingPanelPosition";

/**
 * Menu ⋮ de la liste des entreprises : carte ombrée, icône teintée et aide sous le libellé.
 */
export default function MenuActions({
  open,
  onOpenChange,
  items,
  onAction,
  label = "Actions",
}) {
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const [pos, setPos] = useState(null);

  const place = () => {
    const bouton = triggerRef.current;
    const panneau = panelRef.current;
    if (!bouton || !panneau) return;
    const rect = bouton.getBoundingClientRect();
    setPos(
      computeFloatingPanelPosition(rect, panneau.offsetWidth || 240, panneau.offsetHeight || 160, {
        horizontalAlign: "right",
        minPanelWidth: 228,
        minPanelHeight: 96,
        gap: 8,
      }),
    );
  };

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return undefined;
    }
    place();
    const id = requestAnimationFrame(place);
    return () => cancelAnimationFrame(id);
  }, [open, items]);

  useEffect(() => {
    if (!open) return undefined;
    const fermer = (e) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    const dehors = (e) => {
      if (triggerRef.current?.contains(e.target)) return;
      if (panelRef.current?.contains(e.target)) return;
      onOpenChange(false);
    };
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    document.addEventListener("keydown", fermer);
    document.addEventListener("mousedown", dehors);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      document.removeEventListener("keydown", fermer);
      document.removeEventListener("mousedown", dehors);
    };
  }, [open, onOpenChange]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={(e) => {
          e.stopPropagation();
          onOpenChange(!open);
        }}
        className={cn(
          "grid size-8 cursor-pointer place-items-center !rounded-lg !border !p-0 shadow-sm transition-all duration-200",
          open
            ? "!border-[#3f6377] !bg-[#557C91] !text-white"
            : "!border-slate-200 !bg-white !text-slate-500 hover:!border-[#557C91]/50 hover:!bg-slate-50 hover:!text-slate-800",
        )}
      >
        <MoreVertical size={16} aria-hidden />
      </button>
      {open
        ? createPortal(
            <div
              ref={panelRef}
              role="menu"
              aria-label={label}
              className="admin-menu-pop fixed z-[1400] w-[236px] rounded-xl border border-slate-200/80 bg-white p-1.5 shadow-xl shadow-slate-900/10"
              style={
                pos
                  ? { top: pos.top, left: pos.left }
                  : { top: -9999, left: 0, visibility: "hidden" }
              }
            >
              {items.map((item, index) => {
                const Icone = item.Icone;
                return (
                  <React.Fragment key={item.key}>
                    {item.danger && index > 0 ? (
                      <span aria-hidden className="mx-2 my-1 block h-px bg-slate-100" />
                    ) : null}
                    <button
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (item.disabled) return;
                        onOpenChange(false);
                        onAction(item.key);
                      }}
                      className={cn(
                        "flex w-full items-center gap-2.5 !rounded-lg !border-0 !px-2 !py-1.5 text-left !shadow-none transition-colors duration-150",
                        item.disabled
                          ? "!cursor-not-allowed !bg-transparent opacity-45"
                          : "cursor-pointer",
                        item.danger
                          ? "!bg-transparent !text-rose-600 hover:!bg-rose-50"
                          : "!bg-transparent !text-slate-700 hover:!bg-[#eef3f6]",
                        item.disabled && "hover:!bg-transparent",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-8 shrink-0 place-items-center rounded-lg",
                          item.danger ? "bg-rose-50 text-rose-600" : "bg-[#557C91]/10 text-[#3f6377]",
                        )}
                      >
                        {Icone ? <Icone size={15} aria-hidden /> : null}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[13px] font-semibold leading-tight">
                          {item.label}
                        </span>
                        {item.aide ? (
                          <span
                            className={cn(
                              "mt-0.5 block text-[11px] font-medium leading-tight",
                              item.danger ? "text-rose-400" : "text-slate-400",
                            )}
                          >
                            {item.aide}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </React.Fragment>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
