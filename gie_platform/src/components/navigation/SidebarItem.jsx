// Item du menu latéral — icône Lucide (ligne) + clavier
import React from "react";
import { ChevronRight } from "lucide-react";

export default function SidebarItem({
  icon: Icon,
  label,
  isActive,
  hasSubmenu,
  onClick,
  badge,
  itemRef,
  isOpen,
}) {
  const handleKeyDown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onClick?.(e);
    }
  };

  const isComponent = Icon && !React.isValidElement(Icon);

  return (
    <div
      ref={itemRef}
      className={`sidebar-item${isActive ? " active" : ""}${isOpen ? " sidebar-item--open" : ""}`}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      role="button"
      tabIndex={0}
      aria-label={badge ? `${label}, ${badge} notification${badge === "1" ? "" : "s"}` : label}
      aria-expanded={hasSubmenu ? Boolean(isOpen) : undefined}
      aria-haspopup={hasSubmenu ? "menu" : undefined}
      aria-current={isActive && !hasSubmenu ? "page" : undefined}
    >
      <div className="sidebar-item-content">
        <div className="sidebar-item-icon">
          {isComponent ? (
            <Icon size={20} strokeWidth={1.75} aria-hidden />
          ) : (
            Icon
          )}
        </div>
        <span className="sidebar-item-label">{label}</span>
        {badge ? (
          <span className="sidebar-item-badge" aria-hidden>
            {badge}
          </span>
        ) : null}

        {hasSubmenu ? (
          <ChevronRight
            className={`sidebar-item-arrow${isOpen ? " open" : ""}`}
            size={14}
            strokeWidth={2.25}
            aria-hidden
          />
        ) : null}
      </div>
    </div>
  );
}
