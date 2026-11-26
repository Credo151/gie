// Layout principal : Sidebar + Topbar et Outlet pour le contenu dynamique
import React, { useEffect } from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import authService from "../services/authService";
import { syncFiscalConfig } from "../services/fiscalConfigService";
import Topbar from "../components/navigation/Topbar";
import Sidebar from "../components/navigation/Sidebar";
import RequireCompanyModule from "../components/routing/RequireCompanyModule";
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

  const path = location.pathname.replace(/^\/+/g, "") || "dashboard";
  const currentPage = path.split("/")[0];
  const pageLabels = {
    dashboard: "Dashboard",
    crm: "CRM",
    rh: "Ressources Humaines",
    "gestion-projets": "Gestion projets",
    "gestion-produits": "Gestion produits",
    "gestion-factures": "Gestions factures",
    "ressources-humaines": "Ressources Humaines",
    "gestion-financiere": "Comptabilité",
    comptabilite: "Comptabilité",
    statistiques: "Statistiques",
    administrations: "Administrations",
  };
  const currentPageLabel =
    path === "rh/tableau-de-bord" || path === "rh"
      ? "Tableau de bord RH"
      : path === "comptabilite/tableau-de-bord" || path === "comptabilite"
        ? "Tableau de bord comptabilité"
        : path === "comptabilite/etats"
          ? "États"
          : pageLabels[currentPage] ||
            (currentPage.charAt(0).toUpperCase() + currentPage.slice(1)).replace(
              /-/g,
              " ",
            );

  return (
    <div className="dashboard-layout">
      <div className="sidebar-wrapper">
        <Sidebar currentPage={currentPage} />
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
