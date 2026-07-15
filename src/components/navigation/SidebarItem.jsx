// Component pour chaque item du menu Sidebar
import React from "react";

export default function SidebarItem({
  icon,
  label,
  isActive,
  hasSubmenu,
  onClick,
  badge,
  itemRef,
  isOpen,
}) {
  return (
    <div
      ref={itemRef}
      className={`sidebar-item${isActive ? " active" : ""}${isOpen ? " sidebar-item--open" : ""}`}
      onClick={onClick}
      role="button"
      tabIndex={0}
      aria-label={label}
    >
      <div className="sidebar-item-content">
        <div className="sidebar-item-icon">
          {icon}
        </div>
        <span className="sidebar-item-label">{label}</span>
        {badge && <span className="sidebar-item-badge">{badge}</span>}

        {hasSubmenu ? (
          <svg
            className={`sidebar-item-arrow${isOpen ? " open" : ""}`}
            width="6"
            height="10"
            viewBox="0 0 6 10"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path d="M0.344727 0.0625C0.418718 0.061283 0.490669 0.0883565 0.544922 0.138672L5.20312 4.79688C5.25684 4.85067 5.28711 4.92397 5.28711 5C5.28711 5.07603 5.25684 5.14933 5.20312 5.20312L0.544922 9.86035C0.490611 9.91095 0.41894 9.93872 0.344727 9.9375C0.270388 9.93619 0.199058 9.90609 0.146484 9.85352C0.0939111 9.80094 0.0638116 9.72961 0.0625 9.65527C0.0612794 9.58106 0.0880639 9.50841 0.138672 9.4541L4.5498 5.04395L4.59375 5L0.138672 0.544922H0.139648C0.0890452 0.490611 0.0612795 0.418939 0.0625 0.344727C0.0638116 0.270388 0.0939111 0.199058 0.146484 0.146484C0.199058 0.0939111 0.270388 0.0638116 0.344727 0.0625Z" fill="#431805" stroke="#431805" strokeWidth="0.125"/>
          </svg>
        ) : null}
      </div>
    </div>
  );
}

