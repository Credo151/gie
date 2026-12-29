import React, { useEffect, useMemo, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import EmployeeSidebar from "../components/navigation/EmployeeSidebar";
import Topbar from "../components/navigation/Topbar";
import { EMPLOYEE_MENU_ITEMS } from "../constants/employeeMenu";
import { setDocumentTitle } from "../utils/documentTitle";
import { useLanguage } from "../i18n/LanguageContext";
import { useCompanyAppearance } from "../hooks/useCompanyAppearance";
import "../styles/dashboard.css";
import "../styles/sidebar.css";
import "../styles/topbar.css";
import "../styles/mon-espace-rh.css";

function pageLabelFromPath(pathname) {
  if (pathname.includes("/conges/nouveau")) return "Nouvelle demande";
  if (pathname.match(/\/conges\/[^/]+/)) return "Détail congé";
  const match = EMPLOYEE_MENU_ITEMS.find((item) => {
    if (item.exact) {
      return pathname === item.path || pathname === `${item.path}/`;
    }
    return pathname === item.path || pathname.startsWith(`${item.path}/`);
  });
  return match?.label || "Mon espace";
}

export default function EmployeeLayout() {
  const location = useLocation();
  const { tr } = useLanguage();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const pageLabel = useMemo(
    () => tr(pageLabelFromPath(location.pathname)),
    [location.pathname, tr],
  );

  useCompanyAppearance();

  useEffect(() => {
    setDocumentTitle(pageLabel);
  }, [pageLabel]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileNavOpen]);

  return (
    <div
      className={`dashboard-layout dashboard-layout--employee${
        mobileNavOpen ? " nav-mobile-open" : ""
      }`}
    >
      {mobileNavOpen ? (
        <button
          type="button"
          className="sidebar-mobile-backdrop"
          aria-label="Fermer le menu"
          onClick={() => setMobileNavOpen(false)}
        />
      ) : null}

      <div className="sidebar-wrapper">
        <EmployeeSidebar mobileOpen={mobileNavOpen} />
      </div>

      <div className="main-content">
        <Topbar
          currentPage={pageLabel}
          onMobileMenuOpen={() => setMobileNavOpen(true)}
        />
        <div className="content-area">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
