/**
 * Layout principal : Sidebar + Topbar et Outlet pour le contenu dynamique.
 * Titres Topbar dérivés de navigationConfig (même source que le menu).
 */
import React, { useEffect } from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import authService from "../services/authService";
import { syncFiscalConfig } from "../services/fiscalConfigService";
import Topbar from "../components/navigation/Topbar";
import Sidebar from "../components/navigation/Sidebar";
import RequireCompanyModule from "../components/routing/RequireCompanyModule";
import { getPageTitle } from "../constants/navigationConfig";
import "../styles/dashboard.css";
import "../styles/sidebar.css";
import "../styles/topbar.css";

export default function MainLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = authService.getUser();

  useEffect(() => {
    syncFiscalConfig().catch(() => {});
  }, []);

  const handleLogout = () => {
    const loginPath = authService.getLoginPath();
    authService.logout();
    navigate(loginPath, { replace: true });
  };

  const currentPageLabel = getPageTitle(location.pathname);

  return (
    <div className="dashboard-layout">
      <div className="sidebar-wrapper">
        <Sidebar />
      </div>

      <div className="main-content">
        <Topbar
          currentPage={currentPageLabel}
          onLogout={handleLogout}
          user={user}
        />

        <div className="content-area">
          <RequireCompanyModule>
            <Outlet />
          </RequireCompanyModule>
        </div>
      </div>
    </div>
  );
}
