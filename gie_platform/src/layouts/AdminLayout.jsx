import React, { useEffect } from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import authService from "../services/authService";
import { getAdminPageLabel } from "../constants/adminMenu";
import AdminSidebar from "../components/navigation/AdminSidebar";
import Topbar from "../components/navigation/Topbar";
import { setDocumentTitle } from "../utils/documentTitle";
import { useLanguage } from "../i18n/LanguageContext";
import "../styles/dashboard.css";
import "../styles/sidebar.css";
import "../styles/topbar.css";
import "../styles/super-admin.css";

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { tr } = useLanguage();
  const user = authService.getUser();
  const pageLabel = tr(getAdminPageLabel(location.pathname));

  useEffect(() => {
    setDocumentTitle(pageLabel);
  }, [pageLabel]);

  const handleLogout = () => {
    const loginPath = authService.getLoginPath();
    authService.logout();
    navigate(loginPath, { replace: true });
  };

  return (
    <div className="dashboard-layout">
      <div className="sidebar-wrapper">
        <AdminSidebar />
      </div>
      <div className="main-content">
        <Topbar
          currentPage={pageLabel}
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
