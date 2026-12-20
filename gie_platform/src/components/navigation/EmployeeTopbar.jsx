import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import BrandLogo from "./BrandLogo";
import authService from "../../services/authService";
import ProfileModal from "../features/profile/ProfileModal";
import ChangePasswordModal from "../features/account/ChangePasswordModal";
import ChangeEmailModal from "../features/account/ChangeEmailModal";
import { Mail } from "lucide-react";
import { KeyIcon } from "../icons/KeyIcon";
import { Avatar, DropdownMenu } from "../ui";
import { BellIcon } from "../icons/BellIcon";
import { DropdownIcon } from "../icons/DropdownIcon";
import "../../styles/topbar.css";
import "../../styles/mon-espace-rh.css";
import "../../styles/sidebar.css";
import { EMPLOYEE_MENU_ITEMS } from "../../constants/employeeMenu";

function isItemActive(pathname, item) {
  if (item.exact) {
    return pathname === item.path || pathname === `${item.path}/`;
  }
  return pathname === item.path || pathname.startsWith(`${item.path}/`);
}

function NavLinks({ pathname, onNavigate, className }) {
  return (
    <nav className={className} aria-label="Navigation portail collaborateur">
      {EMPLOYEE_MENU_ITEMS.map((item) => {
        const active = isItemActive(pathname, item);
        return (
          <button
            key={item.id}
            type="button"
            className={`employee-topbar__link${active ? " is-active" : ""}`}
            aria-current={active ? "page" : undefined}
            onClick={() => onNavigate(item.path)}
          >
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}

export default function EmployeeTopbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = authService.getUser();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  const [isEmailOpen, setIsEmailOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(
    () => localStorage.getItem("profileAvatar") || null,
  );
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;

    const onKeyDown = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };

    document.addEventListener("keydown", onKeyDown);
    document.body.classList.add("employee-menu-open");

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.classList.remove("employee-menu-open");
    };
  }, [menuOpen]);

  const handleLogout = () => {
    const loginPath = authService.getLoginPath();
    navigate(loginPath, { replace: true });
    authService.logout();
  };

  const goTo = (path) => {
    setMenuOpen(false);
    navigate(path);
  };

  const userMenuItems = [
    {
      label: "Mon compte",
      onClick: () => setIsProfileOpen(true),
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      ),
    },
    {
      label: "Changer mon e-mail",
      onClick: () => setIsEmailOpen(true),
      icon: <Mail size={16} aria-hidden />,
    },
    {
      label: "Changer mon mot de passe",
      onClick: () => setIsPasswordOpen(true),
      icon: <KeyIcon />,
    },
    { type: "separator" },
    {
      label: "Déconnexion",
      onClick: handleLogout,
      danger: true,
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
      ),
    },
  ];

  return (
    <>
      <header
        className={`employee-topbar${menuOpen ? " is-menu-open" : ""}`}
        role="banner"
      >
        <div className="employee-topbar__bar">
          <div className="employee-topbar__inner">
            <BrandLogo className="employee-topbar__brand" />

            <NavLinks
              pathname={location.pathname}
              onNavigate={goTo}
              className="employee-topbar__nav employee-topbar__nav--desktop"
            />

            <div className="employee-topbar__actions">
              <button
                type="button"
                className={`employee-topbar__menu-toggle${menuOpen ? " is-open" : ""}`}
                aria-label={menuOpen ? "Fermer le menu" : "Ouvrir le menu"}
                aria-expanded={menuOpen}
                aria-controls="employee-mobile-nav"
                onClick={() => setMenuOpen((open) => !open)}
              >
                <span />
                <span />
                <span />
              </button>

              <button
                type="button"
                className="icon-button notifications-button"
                aria-label="Notifications"
              >
                <BellIcon />
                <span className="notification-badge">4</span>
              </button>

              <DropdownMenu
                trigger={
                  <button
                    type="button"
                    className="user-button"
                    aria-label="Menu utilisateur"
                  >
                    <Avatar
                      src={avatarUrl || user?.avatarUrl}
                      fallback={
                        user?.fullName?.[0] || user?.username?.[0] || "C"
                      }
                      size="sm"
                    />
                    <span className="employee-topbar__user-name">
                      {user?.fullName || user?.username || "Collaborateur"}
                    </span>
                    <DropdownIcon />
                  </button>
                }
                items={userMenuItems}
                align="right"
              />
            </div>
          </div>
        </div>

        {menuOpen ? (
          <button
            type="button"
            className="employee-topbar__backdrop"
            aria-label="Fermer le menu"
            onClick={() => setMenuOpen(false)}
          />
        ) : null}

        <div
          id="employee-mobile-nav"
          className={`employee-topbar__panel${menuOpen ? " is-open" : ""}`}
          aria-hidden={!menuOpen}
        >
          <NavLinks
            pathname={location.pathname}
            onNavigate={goTo}
            className="employee-topbar__nav employee-topbar__nav--mobile"
          />
        </div>
      </header>

      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        user={user}
        onAvatarChange={setAvatarUrl}
      />
      <ChangePasswordModal
        isOpen={isPasswordOpen}
        onClose={() => setIsPasswordOpen(false)}
      />
      <ChangeEmailModal
        isOpen={isEmailOpen}
        onClose={() => setIsEmailOpen(false)}
        currentEmail={user?.email || ""}
      />
    </>
  );
}
