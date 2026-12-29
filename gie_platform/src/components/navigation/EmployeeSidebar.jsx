import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  CalendarDays,
  FileText,
  FolderKanban,
  GraduationCap,
  Home,
  UserRound,
} from "lucide-react";
import BrandLogo from "./BrandLogo";
import SidebarItem from "./SidebarItem";
import { EMPLOYEE_MENU_ITEMS } from "../../constants/employeeMenu";
import { useLanguage } from "../../i18n/LanguageContext";
import { getMyProjectsActivity } from "../../services/employeePortalService";
import useProjectActivityBadge from "../features/projects/useProjectActivityBadge";
import authService from "../../services/authService";
import { NAVIGATION_MODULES } from "../../constants/navigationConfig";
import { SIDEBAR_MODULE_KEY } from "../../constants/sidebarModules";
import { employeeHasAdminAccess } from "../../utils/authRedirect";

const ICONS = {
  accueil: Home,
  conges: CalendarDays,
  bulletins: FileText,
  projets: FolderKanban,
  formations: GraduationCap,
  profil: UserRound,
};

function isItemActive(pathname, item) {
  if (item.exact) {
    return pathname === item.path || pathname === `${item.path}/`;
  }
  return pathname === item.path || pathname.startsWith(`${item.path}/`);
}

export default function EmployeeSidebar({ mobileOpen = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { tr } = useLanguage();
  const projetsBadge = useProjectActivityBadge(getMyProjectsActivity);
  const user = authService.getUser();
  const adminModules = employeeHasAdminAccess(user)
    ? NAVIGATION_MODULES.filter((mod) => {
        const key = SIDEBAR_MODULE_KEY[mod.id];
        return key && authService.getEnabledModules().includes(key);
      })
    : [];

  return (
    <aside
      className={`sidebar sidebar--employee${mobileOpen ? " is-mobile-open" : ""}`}
      aria-label={tr("Menu collaborateur")}
    >
      <div className="sidebar-brand">
        <BrandLogo className="sidebar-brand__logo" preferCompanyLogo />
      </div>

      <div className="sidebar-scroll-area">
        <p className="sidebar-section-label">{tr("Mon espace")}</p>
        <nav className="sidebar-nav" aria-label={tr("Navigation portail collaborateur")}>
          {EMPLOYEE_MENU_ITEMS.map((item) => {
            const Icone = ICONS[item.id] || Home;
            return (
              <SidebarItem
                key={item.id}
                icon={Icone}
                label={tr(item.label)}
                badge={item.id === "projets" ? projetsBadge : null}
                isActive={isItemActive(location.pathname, item)}
                onClick={() => navigate(item.path)}
              />
            );
          })}
        </nav>
        {adminModules.length ? (
          <>
            <p className="sidebar-section-label">{tr("Administration")}</p>
            <nav className="sidebar-nav" aria-label={tr("Modules d'administration autorisés")}>
              {adminModules.map((mod) => (
                <SidebarItem
                  key={mod.id}
                  icon={mod.icon}
                  label={tr(mod.label)}
                  isActive={
                    location.pathname === mod.basePath ||
                    location.pathname.startsWith(`${mod.basePath}/`)
                  }
                  onClick={() => navigate(mod.basePath)}
                />
              ))}
            </nav>
          </>
        ) : null}
      </div>

      <div className="sidebar-waves" aria-hidden="true">
        <svg
          className="sidebar-waves__svg"
          viewBox="0 0 288 180"
          xmlns="http://www.w3.org/2000/svg"
          preserveAspectRatio="none"
        >
          <path
            className="sidebar-waves__layer sidebar-waves__layer--back"
            d="M-8 96C36 58 72 128 118 86C164 44 208 18 296 46V180H-8V96Z"
          />
          <path
            className="sidebar-waves__layer sidebar-waves__layer--mid"
            d="M-8 118C40 88 78 148 132 112C186 76 232 64 296 90V180H-8V118Z"
          />
          <path
            className="sidebar-waves__layer sidebar-waves__layer--front"
            d="M-8 144C46 128 92 162 148 146C204 130 248 122 296 138V180H-8V144Z"
          />
        </svg>
      </div>
    </aside>
  );
}
