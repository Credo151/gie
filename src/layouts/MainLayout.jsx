// Layout principal : Sidebar + Topbar et Outlet pour le contenu dynamique
import React from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import authService from "../services/authService";
import Topbar from "../components/navigation/Topbar";
import Sidebar from "../components/navigation/Sidebar";
import "../styles/dashboard.css";
import "../styles/sidebar.css";
import "../styles/topbar.css";

export default function MainLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = authService.getUser();
  // Layout desktop-only : sidebar et topbar fixes

  // Protection globale des routes enfants
  if (!authService.isAuthenticated()) {
    navigate("/login");
    return null;
  }

  const handleLogout = () => {
    authService.logout();
    navigate("/login");
  };

  // currentPage (ex: 'dashboard') utilisé par Sidebar pour l'état actif et par Topbar pour le titre
  const path = location.pathname.replace(/^\/+/g, "") || "dashboard";
  const currentPage = path.split("/")[0];
  const pageLabels = {
    crm: "CRM",
    "gestion-projets": "Gestion projets",
    "gestion-produits": "Gestion produits",
    "gestion-factures": "Gestions factures",
    "ressources-humaines": "Ressources Humaines",
  };
  const currentPageLabel =
    pageLabels[currentPage] ||
    (currentPage.charAt(0).toUpperCase() + currentPage.slice(1)).replace(/-/g, " ");

  return (
    <div className="dashboard-layout">

      {/* Sidebar fixe à gauche */}
      <div className="sidebar-wrapper">
        <Sidebar currentPage={currentPage} />
      </div>

      {/* Contenu principal */}
      <div className="main-content">
        <Topbar
          currentPage={currentPageLabel}
          onLogout={handleLogout}
          user={user}
        />

        <div className="content-area">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
