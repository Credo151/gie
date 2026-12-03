/**
 * Topbar — titre de page + actions (menu mobile, palette, notifs, profil).
 */
import React, { useEffect, useState } from "react";
import {
  Bell,
  ChevronDown,
  KeyRound,
  LogOut,
  Menu,
  Palette,
  UserRound,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import authService from "../../services/authService";
import { HOLDING } from "../../constants/companyTypes";
import {
  getSubsidiaryContext,
  SUBSIDIARY_CONTEXT_EVENT,
} from "../../services/subsidiaryContext";
import SubsidiaryContextBanner from "./SubsidiaryContextBanner";
import {
  CompanyFilialeSlot,
  CompanyGroupSlot,
  CompanyScopeProvider,
} from "./CompanyScopeBar";
import { isCompanyStaff, isPlatformStaff } from "../../utils/authRedirect";
import ProfileModal from "../features/profile/ProfileModal";
import ChangePasswordModal from "../features/account/ChangePasswordModal";
import NotificationsPanel from "./NotificationsPanel";
import { Avatar, DropdownMenu } from "../ui";
import {
  getUnreadCount,
  listNotifications,
  subscribeNotifications,
} from "../../services/notificationsService";
import { scheduleBrandFavicon } from "../../services/brandFavicon";
import "../../styles/topbar.css";

const BRAND_STORAGE_KEY = "gie_brand_palette";
const BRAND_BLUE = "blue";
const BRAND_VIOLET = "violet";

function readStoredBrand() {
  try {
    const v = localStorage.getItem(BRAND_STORAGE_KEY);
    return v === BRAND_VIOLET ? BRAND_VIOLET : BRAND_BLUE;
  } catch {
    return BRAND_BLUE;
  }
}

function applyBrand(brand) {
  document.documentElement.setAttribute("data-brand", brand);
}

export default function Topbar({
  currentPage = "Dashboard",
  onMobileMenuOpen,
}) {
  const navigate = useNavigate();
  const [brand, setBrand] = useState(readStoredBrand);
  const [paletteSpinning, setPaletteSpinning] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState(listNotifications);
  const [unread, setUnread] = useState(getUnreadCount);
  const [avatarUrl, setAvatarUrl] = useState(
    () => localStorage.getItem("profileAvatar") || null,
  );
  const user = authService.getUser();
  const isPlatform = Boolean(isPlatformStaff(user));
  const isCompany = Boolean(isCompanyStaff(user)) && !isPlatform;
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

  useEffect(() => {
    applyBrand(brand);
    try {
      localStorage.setItem(BRAND_STORAGE_KEY, brand);
    } catch {
      /* ignore */
    }
  }, [brand]);

  useEffect(() => {
    return subscribeNotifications((list) => {
      setNotifications(list);
      setUnread(list.filter((n) => !n.read).length);
    });
  }, []);

  const handleAvatarChange = (newAvatarUrl) => {
    setAvatarUrl(newAvatarUrl);
  };

  const handleLogout = () => {
    const loginPath = authService.getLoginPath();
    // Une seule navigation (SPA) : un rechargement complet après logout()
    // faisait afficher la page de connexion deux fois.
    navigate(loginPath, { replace: true });
    authService.logout();
  };

  const toggleBrandPalette = () => {
    if (paletteSpinning) return;

    const next = brand === BRAND_VIOLET ? BRAND_BLUE : BRAND_VIOLET;
    setPaletteSpinning(true);

    /* Morph ~1 s des tokens marque sur toute la page */
    document.documentElement.classList.add("brand-animating");
    /* double rAF : laisse le navigateur peindre l’état “animating” avant le swap */
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        applyBrand(next);
        setBrand(next);
        scheduleBrandFavicon(next);
      });
    });

    window.setTimeout(() => {
      document.documentElement.classList.remove("brand-animating");
    }, 1100);
    window.setTimeout(() => setPaletteSpinning(false), 600);
  };

  const isViolet = brand === BRAND_VIOLET;

  const menuItems = [
    {
      label: "Mon compte",
      onClick: () => setIsProfileOpen(true),
      icon: <UserRound size={16} aria-hidden />,
    },
    {
      label: "Changer mon mot de passe",
      onClick: () => setIsPasswordOpen(true),
      icon: <KeyRound size={16} aria-hidden />,
    },
    { type: "separator" },
    {
      label: "Déconnexion",
      onClick: handleLogout,
      danger: true,
      icon: <LogOut size={16} aria-hidden />,
    },
  ];

  const barre = (
    <>
      {showSubsidiaryBanner ? <SubsidiaryContextBanner /> : null}
      <div className="topbar">
        <div className="topbar-inner">
          <div
            className={`topbar-left${isCompany ? " topbar-left--scope" : ""}`}
          >
            <button
              type="button"
              className="topbar-icon-btn topbar-icon-btn--menu"
              onClick={onMobileMenuOpen}
              aria-label="Ouvrir le menu"
              aria-controls="app-sidebar"
            >
              <Menu size={18} aria-hidden />
            </button>
            {isCompany ? (
              <CompanyGroupSlot />
            ) : (
              <h1 className="topbar-title">{currentPage}</h1>
            )}
          </div>

          {isCompany ? (
            <h1 className="topbar-title min-w-0 flex-1 truncate">{currentPage}</h1>
          ) : null}

          <div className="topbar-right">
            {isCompany ? <CompanyFilialeSlot /> : null}
            <button
              type="button"
              className={`topbar-icon-btn topbar-icon-btn--palette${
                paletteSpinning ? " is-switching" : ""
              }`}
              onClick={toggleBrandPalette}
              disabled={paletteSpinning}
              aria-label={
                isViolet
                  ? "Passer au thème ardoise"
                  : "Passer au thème Quitus (teal)"
              }
              aria-pressed={isViolet}
            >
              <Palette size={16} aria-hidden />
            </button>

            <div className="topbar-notif-wrap">
              <button
                type="button"
                className={`topbar-icon-btn topbar-icon-btn--notif${
                  notifOpen ? " is-open" : ""
                }`}
                aria-label={
                  unread > 0
                    ? `Notifications, ${unread} non lues`
                    : "Notifications"
                }
                aria-expanded={notifOpen}
                aria-haspopup="dialog"
                onClick={() => setNotifOpen((v) => !v)}
              >
                <Bell size={16} aria-hidden />
                {unread > 0 ? (
                  <span className="topbar-icon-btn__badge">
                    {unread > 9 ? "9+" : unread}
                  </span>
                ) : null}
              </button>
              <NotificationsPanel
                open={notifOpen}
                onClose={() => setNotifOpen(false)}
                items={notifications}
                onChange={(list) => {
                  setNotifications(list);
                  setUnread(list.filter((n) => !n.read).length);
                }}
              />
            </div>

            <DropdownMenu
              trigger={
                <button
                  type="button"
                  className="topbar-user-btn"
                  aria-label="Menu utilisateur"
                >
                  <Avatar
                    src={avatarUrl || user?.avatarUrl}
                    fallback={
                      user?.fullName?.[0] || user?.username?.[0] || "A"
                    }
                    size="sm"
                    className="bg-white/20 text-white"
                  />
                  <ChevronDown size={14} aria-hidden stroke="currentColor" />
                </button>
              }
              items={menuItems}
              align="right"
            />
          </div>
        </div>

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

  if (!isCompany) return barre;
  return <CompanyScopeProvider>{barre}</CompanyScopeProvider>;
}
