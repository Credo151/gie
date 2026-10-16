// Topbar - Barre supérieure du Dashboard
import React, { useEffect, useState } from "react";
import authService from "../../services/authService";
import { HOLDING } from "../../constants/companyTypes";
import {
  getSubsidiaryContext,
  SUBSIDIARY_CONTEXT_EVENT,
} from "../../services/subsidiaryContext";
import SubsidiaryContextBanner from "./SubsidiaryContextBanner";
import "../../styles/topbar.css";
// Mon fichier Sidebar.jsx est dans navigation/, il doit chercher ../../styles/
import { BellIcon } from "../icons/BellIcon";
import { DropdownIcon } from "../icons/DropdownIcon";
import ProfileModal from "../features/profile/ProfileModal";
import ChangePasswordModal from "../features/account/ChangePasswordModal";
import { KeyIcon } from "../icons/KeyIcon";
import { Avatar, DropdownMenu } from "../ui";

export default function Topbar({ currentPage = "Dashboard" }) {
  const [darkMode, setDarkMode] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(() => localStorage.getItem('profileAvatar') || null);
  const user = authService.getUser();
  const [subsidiaryCtx, setSubsidiaryCtx] = useState(() =>
    getSubsidiaryContext(),
  );
  const showSubsidiaryBanner =
    user?.companyType === HOLDING && Boolean(subsidiaryCtx?.companyId);

  useEffect(() => {
    const refresh = () => setSubsidiaryCtx(getSubsidiaryContext());
    window.addEventListener(SUBSIDIARY_CONTEXT_EVENT, refresh);
    return () => window.removeEventListener(SUBSIDIARY_CONTEXT_EVENT, refresh);
  }, []);

  // Callback quand le profil est enregistré avec une nouvelle photo
  const handleAvatarChange = (newAvatarUrl) => {
    setAvatarUrl(newAvatarUrl);
  };

  const handleLogout = () => {
    const loginPath = authService.getLoginPath();
    authService.logout();
    window.location.href = loginPath;
  };

  const toggleDarkMode = () => {
    setDarkMode(!darkMode);
    // TODO: Implémenter le changement de thème global
  };

  const menuItems = [
    {
      label: "Mon compte",
      onClick: () => setIsProfileOpen(true),
      icon: <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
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
      icon: <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
    }
  ];

  return (
    <>
      {showSubsidiaryBanner ? <SubsidiaryContextBanner /> : null}
      <div className="topbar">
      <div className="topbar-inner">
        {/* Left: page title */}
        <div className="topbar-left">
          <h1 className="topbar-title">{currentPage}</h1>
        </div>

        {/* Right: actions */}
        <div className="topbar-right">
          <button className="mode-button" onClick={toggleDarkMode} aria-label={darkMode ? "Passer en mode clair" : "Passer en mode sombre"}>
            <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 17 17" fill="none">
              <path d="M8.33301 14.667C8.42141 14.667 8.50682 14.7021 8.56934 14.7646C8.63164 14.8271 8.66699 14.9117 8.66699 15V15.833C8.66699 15.9214 8.63185 16.0068 8.56934 16.0693C8.50682 16.1318 8.42141 16.167 8.33301 16.167C8.2448 16.1669 8.16008 16.1317 8.09766 16.0693C8.03514 16.0068 8 15.9214 8 15.833V15C8 14.9117 8.03525 14.8271 8.09766 14.7646C8.16009 14.7022 8.24472 14.6671 8.33301 14.667ZM13.04 12.7041C13.0843 12.7045 13.1283 12.714 13.1689 12.7314C13.2095 12.7489 13.2467 12.7739 13.2773 12.8057L13.2832 12.8115L13.8721 13.4014C13.9186 13.4479 13.951 13.5068 13.9639 13.5713C13.9767 13.6359 13.9696 13.7037 13.9443 13.7646C13.9191 13.8254 13.876 13.8775 13.8213 13.9141C13.767 13.9502 13.702 13.9697 13.6357 13.9697L13.5713 13.9639C13.55 13.9596 13.5289 13.9527 13.5088 13.9443C13.4687 13.9277 13.432 13.9038 13.4014 13.873V13.8721L12.8115 13.2832L12.8057 13.2773L12.7627 13.2266C12.7503 13.2086 12.7401 13.1891 12.7314 13.1689C12.714 13.1283 12.7045 13.0843 12.7041 13.04C12.7037 12.9959 12.7118 12.952 12.7285 12.9111C12.7453 12.8702 12.7705 12.8331 12.8018 12.8018C12.8331 12.7705 12.8702 12.7453 12.9111 12.7285C12.952 12.7118 12.9959 12.7037 13.04 12.7041ZM3.62695 12.7041C3.67106 12.7038 3.71502 12.7118 3.75586 12.7285C3.79678 12.7453 3.83397 12.7705 3.86523 12.8018C3.89644 12.833 3.92077 12.8703 3.9375 12.9111C3.95424 12.9521 3.96326 12.9958 3.96289 13.04C3.96251 13.0843 3.95302 13.1283 3.93555 13.1689C3.91808 13.2095 3.89311 13.2466 3.86133 13.2773L3.85449 13.2832L3.26465 13.873C3.23395 13.9037 3.19732 13.9277 3.15723 13.9443C3.11652 13.9612 3.07429 13.9698 3.03125 13.9697H3.03027C2.96439 13.9697 2.89954 13.9506 2.84473 13.9141C2.7901 13.8775 2.7479 13.8253 2.72266 13.7646C2.69739 13.7037 2.69028 13.636 2.70312 13.5713C2.71602 13.5068 2.74742 13.4469 2.79395 13.4004L3.38379 12.8115L3.38965 12.8057C3.4204 12.7738 3.45739 12.7489 3.49805 12.7314C3.53872 12.714 3.5827 12.7045 3.62695 12.7041ZM0.833008 8H1.66699C1.75528 8.00009 1.83991 8.03522 1.90234 8.09766C1.96478 8.16009 1.99991 8.24472 2 8.33301C2 8.42141 1.96486 8.50682 1.90234 8.56934C1.83992 8.63167 1.7552 8.66691 1.66699 8.66699H0.833008C0.744796 8.66691 0.660076 8.63167 0.597656 8.56934C0.535144 8.50682 0.5 8.42141 0.5 8.33301C0.500086 8.24472 0.535221 8.16009 0.597656 8.09766C0.660092 8.03522 0.74472 8.00009 0.833008 8ZM15 8H15.833C15.9214 8 16.0068 8.03514 16.0693 8.09766C16.1317 8.16008 16.1669 8.2448 16.167 8.33301C16.167 8.42141 16.1318 8.50682 16.0693 8.56934C16.0068 8.63185 15.9214 8.66699 15.833 8.66699H15C14.9117 8.66699 14.8271 8.63164 14.7646 8.56934C14.7021 8.50682 14.667 8.42141 14.667 8.33301C14.6671 8.24472 14.7022 8.16009 14.7646 8.09766C14.8271 8.03525 14.9117 8 15 8ZM3.03711 2.70703C3.12427 2.70627 3.20867 2.73939 3.27148 2.7998L3.85449 3.38379C3.90099 3.43032 3.93339 3.48921 3.94629 3.55371C3.95914 3.61836 3.95198 3.68617 3.92676 3.74707C3.90155 3.80772 3.85926 3.85994 3.80469 3.89648C3.74991 3.9331 3.68503 3.95212 3.61914 3.95215H3.61816C3.57475 3.95213 3.53132 3.94436 3.49121 3.92773C3.45104 3.91105 3.41451 3.88627 3.38379 3.85547V3.85449L2.7998 3.27148H2.80078C2.74007 3.20862 2.70627 3.1245 2.70703 3.03711C2.70785 2.9498 2.74294 2.86644 2.80469 2.80469C2.86644 2.74294 2.9498 2.70785 3.03711 2.70703ZM13.6289 2.70703C13.7163 2.70779 13.8005 2.74288 13.8623 2.80469C13.924 2.86642 13.9591 2.94987 13.96 3.03711C13.9607 3.12443 13.9268 3.20864 13.8662 3.27148L13.2822 3.85547C13.2515 3.88619 13.2149 3.9111 13.1748 3.92773C13.1346 3.94433 13.0913 3.95219 13.0479 3.95215C12.9819 3.95213 12.9171 3.93311 12.8623 3.89648C12.8076 3.85988 12.7645 3.8079 12.7393 3.74707C12.714 3.68617 12.7078 3.61836 12.7207 3.55371C12.7336 3.48939 12.7652 3.43025 12.8115 3.38379L13.3945 2.80078C13.4573 2.74016 13.5417 2.70638 13.6289 2.70703ZM8.33301 0.5C8.42141 0.5 8.50682 0.535144 8.56934 0.597656C8.63167 0.660076 8.66691 0.744796 8.66699 0.833008V1.66699C8.66691 1.7552 8.63167 1.83992 8.56934 1.90234C8.50682 1.96486 8.42141 2 8.33301 2C8.24472 1.99991 8.16009 1.96478 8.09766 1.90234C8.03522 1.83991 8.00009 1.75528 8 1.66699V0.833008C8.00009 0.74472 8.03522 0.660092 8.09766 0.597656C8.16009 0.535221 8.24472 0.500086 8.33301 0.5Z" fill="#EE9112" stroke="#EE9112" />
            </svg>
          </button>

          <button className="icon-button notifications-button" aria-label="Notifications">
            <BellIcon />
            <span className="notification-badge">4</span>
          </button>

          {/* User Menu with Avatar and Dropdown */}
          <DropdownMenu
            trigger={
              <button className="user-button" aria-label="Menu utilisateur">
                <Avatar
                  src={avatarUrl || user?.avatarUrl}
                  fallback={user?.fullName?.[0] || user?.username?.[0] || "A"}
                  size="sm"
                />
                <DropdownIcon />
              </button>
            }
            items={menuItems}
            align="right"
          />
        </div>
      </div>

      {/* Modal Profil */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        user={user}
        onAvatarChange={handleAvatarChange}
      />
      <ChangePasswordModal
        isOpen={isPasswordOpen}
        onClose={() => setIsPasswordOpen(false)}
      />
    </div>
    </>
  );
}

