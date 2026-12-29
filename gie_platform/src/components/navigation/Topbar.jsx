/**
 * Topbar — titre de page + actions (menu mobile, palette, notifs, profil).
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  Building2,
  ChevronDown,
  KeyRound,
  LogOut,
  Mail,
  Menu,
  Palette,
  UserRound,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import authService from "../../services/authService";
import {
  CompanyFilialeSlot,
  CompanyGroupSlot,
  CompanyScopeProvider,
} from "./CompanyScopeBar";
import { isCompanyStaff, isEmployee, isPlatformStaff } from "../../utils/authRedirect";
import {
  getMyNotifications,
  markAllMyNotificationsRead,
  markMyNotificationRead,
} from "../../services/employeePortalService";
import ProfileModal from "../features/profile/ProfileModal";
import ChangePasswordModal from "../features/account/ChangePasswordModal";
import ChangeEmailModal from "../features/account/ChangeEmailModal";
import NotificationsPanel from "./NotificationsPanel";
import { Avatar, DropdownMenu } from "../ui";
import LanguageSwitcher from "../ui/LanguageSwitcher";
import { useLanguage } from "../../i18n/LanguageContext";
import {
  getUnreadCount,
  listNotifications,
  markAllAsRead,
  markAsRead,
  subscribeNotifications,
} from "../../services/notificationsService";
import { scheduleBrandFavicon } from "../../services/brandFavicon";
import { useAppliedAppearance } from "../../hooks/useCompanyAppearance";
import "../../styles/topbar.css";

function mergeNotifications(local, server) {
  const seen = new Set();
  const merged = [];
  for (const item of [...(server || []), ...(local || [])]) {
    const key = String(item?.id);
    if (!item || seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged;
}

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
  const { t, tr } = useLanguage();
  const [brand, setBrand] = useState(readStoredBrand);
  const [paletteSpinning, setPaletteSpinning] = useState(false);
  // Couleur choisie par l'entreprise : elle remplace le thème personnel.
  const hasCompanyColor = Boolean(useAppliedAppearance().plateforme);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  const [isEmailOpen, setIsEmailOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const employeePortal = isEmployee(authService.getUser());
  const [notifications, setNotifications] = useState(() =>
    employeePortal ? [] : listNotifications(),
  );
  const [unread, setUnread] = useState(() =>
    employeePortal ? 0 : getUnreadCount(),
  );
  const [avatarUrl, setAvatarUrl] = useState(
    () => localStorage.getItem("profileAvatar") || null,
  );
  const user = authService.getUser();
  const isPlatform = Boolean(isPlatformStaff(user));
  const isCompany = Boolean(isCompanyStaff(user)) && !isPlatform;
  const employee = isEmployee(user);
  const mergesServerNotifications = isCompany || isPlatform;
  const espace =
    user?.role === "company_user"
      ? user.companyRole?.description || user.companyRole?.name || ""
      : user?.role === "rh_manager"
        ? "Ressources Humaines"
        : "";

  const serverItems = useRef([]);

  const applyNotificationList = useCallback((list) => {
    const items = Array.isArray(list) ? list : [];
    setNotifications(items);
    setUnread(items.filter((n) => !n.read).length);
  }, []);

  const publishCompanyNotifications = useCallback(
    (local, server = serverItems.current) => {
      serverItems.current = Array.isArray(server) ? server : [];
      applyNotificationList(mergeNotifications(local, serverItems.current));
    },
    [applyNotificationList],
  );

  useEffect(() => {
    applyBrand(hasCompanyColor ? BRAND_BLUE : brand);
    try {
      localStorage.setItem(BRAND_STORAGE_KEY, brand);
    } catch {
      /* ignore */
    }
  }, [brand, hasCompanyColor]);

  useEffect(() => {
    if (employee) return undefined;
    const sync = (list) => {
      if (mergesServerNotifications) publishCompanyNotifications(list);
      else applyNotificationList(list);
    };
    sync(listNotifications());
    return subscribeNotifications(sync);
  }, [
    applyNotificationList,
    employee,
    mergesServerNotifications,
    publishCompanyNotifications,
    user?.companyId,
    user?.role,
  ]);

  useEffect(() => {
    if (!employee && !mergesServerNotifications) return undefined;
    let cancelled = false;
    const load = () => {
      getMyNotifications()
        .then((list) => {
          if (cancelled) return;
          if (employee) {
            applyNotificationList(list);
            return;
          }
          publishCompanyNotifications(listNotifications(), list);
        })
        .catch(() => {});
    };
    load();
    const timer = window.setInterval(load, 30000);
    window.addEventListener("focus", load);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [
    applyNotificationList,
    employee,
    mergesServerNotifications,
    publishCompanyNotifications,
  ]);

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
      label: t("topbar.myAccount"),
      onClick: () => setIsProfileOpen(true),
      icon: <UserRound size={16} aria-hidden />,
    },
    {
      label: t("topbar.changeEmail"),
      onClick: () => setIsEmailOpen(true),
      icon: <Mail size={16} aria-hidden />,
    },
    {
      label: t("topbar.changePassword"),
      onClick: () => setIsPasswordOpen(true),
      icon: <KeyRound size={16} aria-hidden />,
    },
    { type: "separator" },
    {
      label: t("topbar.logout"),
      onClick: handleLogout,
      danger: true,
      icon: <LogOut size={16} aria-hidden />,
    },
  ];

  const barre = (
    <>
      <div className="topbar">
        <div className={`topbar-inner${isCompany ? " topbar-inner--company" : ""}`}>
          <button
            type="button"
            className="topbar-icon-btn topbar-icon-btn--menu"
            onClick={onMobileMenuOpen}
            aria-label={t("topbar.openMenu")}
            aria-controls="app-sidebar"
          >
            <Menu size={18} aria-hidden />
          </button>
          <div
            className={`topbar-left${isCompany ? " topbar-left--scope" : ""}`}
          >
            {isCompany ? (
              <>
                <CompanyGroupSlot />
                {espace ? (
                  <span
                    className="topbar-espace inline-flex h-9 max-w-[16rem] min-w-0 items-center gap-1 overflow-hidden rounded-md bg-emerald-50 px-2.5 text-sm text-emerald-800 ring-1 ring-emerald-200"
                    title={`${tr("Espace")} ${tr(espace)}`}
                  >
                    <span className="shrink-0">{tr("Espace")}</span>
                    <strong className="min-w-0 truncate">{tr(espace)}</strong>
                  </span>
                ) : null}
              </>
            ) : (
              <h1 className="topbar-title">{tr(currentPage)}</h1>
            )}
          </div>

          {isCompany ? (
            <h1 className="topbar-title min-w-0 flex-1 truncate">{tr(currentPage)}</h1>
          ) : null}

          <div className="topbar-context">
            <LanguageSwitcher />
            {isCompany ? <CompanyFilialeSlot /> : null}
            {employee && user?.companyName ? (
              <span
                className="hidden sm:inline-flex h-9 max-w-[16rem] min-w-0 items-center gap-1.5 overflow-hidden rounded-[4px] border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700"
                title={
                  user.parentCompanyName
                    ? `${user.companyName} · ${user.parentCompanyName}`
                    : user.companyName
                }
              >
                <Building2 size={14} className="shrink-0 text-slate-500" aria-hidden />
                <span className="min-w-0 truncate">{user.companyName}</span>
              </span>
            ) : null}
          </div>

          <div className="topbar-actions">
            {hasCompanyColor ? null : (
              <button
                type="button"
                className={`topbar-icon-btn topbar-icon-btn--palette${
                  paletteSpinning ? " is-switching" : ""
                }`}
                onClick={toggleBrandPalette}
                disabled={paletteSpinning}
                aria-label={
                  isViolet
                    ? tr("Passer au thème ardoise")
                    : tr("Passer au thème Quitus (teal)")
                }
                aria-pressed={isViolet}
              >
                <Palette size={16} aria-hidden />
              </button>
            )}

            <div className="topbar-notif-wrap">
              <button
                type="button"
                className={`topbar-icon-btn topbar-icon-btn--notif${
                  notifOpen ? " is-open" : ""
                }`}
                aria-label={
                  unread > 0
                    ? `${t("topbar.notifications")} (${unread})`
                    : t("topbar.notifications")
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
                onChange={applyNotificationList}
                onMarkRead={
                  employee || mergesServerNotifications
                    ? async (n) => {
                        const fromServer =
                          employee ||
                          serverItems.current.some((item) => String(item.id) === String(n.id));
                        if (fromServer) {
                          const server = await markMyNotificationRead(n.id);
                          if (employee) return server;
                          serverItems.current = server;
                          return mergeNotifications(listNotifications(), server);
                        }
                        return mergeNotifications(markAsRead(n.id), serverItems.current);
                      }
                    : undefined
                }
                onMarkAll={
                  employee || mergesServerNotifications
                    ? async () => {
                        const server = await markAllMyNotificationsRead();
                        if (employee) return server;
                        serverItems.current = server;
                        return mergeNotifications(markAllAsRead(), server);
                      }
                    : undefined
                }
              />
            </div>

            <DropdownMenu
              trigger={
                <button
                  type="button"
                  className="topbar-user-btn"
                  aria-label={t("topbar.userMenu")}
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
        <ChangeEmailModal
          isOpen={isEmailOpen}
          onClose={() => setIsEmailOpen(false)}
          currentEmail={user?.email || ""}
        />
      </div>
    </>
  );

  if (!isCompany) return barre;
  return <CompanyScopeProvider>{barre}</CompanyScopeProvider>;
}
