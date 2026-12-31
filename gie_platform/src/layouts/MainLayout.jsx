/**
 * Layout principal : Sidebar + Topbar et Outlet pour le contenu dynamique.
 * Titres Topbar dérivés de navigationConfig (même source que le menu).
 */
import React, { useEffect, useState } from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import authService from "../services/authService";
import { syncFiscalConfig } from "../services/fiscalConfigService";
import { getCompanyBrand } from "../services/companyBrand";
import Topbar from "../components/navigation/Topbar";
import Sidebar from "../components/navigation/Sidebar";
import ImpersonationBanner from "../components/navigation/ImpersonationBanner";
import RequireCompanyModule from "../components/routing/RequireCompanyModule";
import { getPageTitle } from "../constants/navigationConfig";
import { setDocumentTitle } from "../utils/documentTitle";
import { useLanguage } from "../i18n/LanguageContext";
import { useCompanyAppearance } from "../hooks/useCompanyAppearance";
import {
  getSubsidiaryContext,
  SUBSIDIARY_CONTEXT_EVENT,
} from "../services/subsidiaryContext";
import "../styles/dashboard.css";
import "../styles/sidebar.css";
import "../styles/topbar.css";

function clePerimetre() {
  const ctx = getSubsidiaryContext();
  if (!ctx) return "home";
  return [ctx.level || "", ctx.motherId || "", ctx.companyId || "", ctx.filialeCode || ""].join(":");
}

export default function MainLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { tr } = useLanguage();
  const user = authService.getUser();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [perimetre, setPerimetre] = useState(clePerimetre);
  const currentPageLabel = tr(getPageTitle(location.pathname));

  useCompanyAppearance();

  useEffect(() => {
    syncFiscalConfig().catch(() => {});
    getCompanyBrand({ force: true }).catch(() => {});
  }, [perimetre]);

  useEffect(() => {
    setDocumentTitle(currentPageLabel);
  }, [currentPageLabel]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const sync = () => setPerimetre(clePerimetre());
    window.addEventListener(SUBSIDIARY_CONTEXT_EVENT, sync);
    return () => window.removeEventListener(SUBSIDIARY_CONTEXT_EVENT, sync);
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileNavOpen]);

  const handleLogout = () => {
    const loginPath = authService.getLoginPath();
    authService.logout();
    navigate(loginPath, { replace: true });
  };

  return (
    <div className={`dashboard-layout${mobileNavOpen ? " nav-mobile-open" : ""}`}>
      {mobileNavOpen ? (
        <button
          type="button"
          className="sidebar-mobile-backdrop"
          aria-label="Fermer le menu"
          onClick={() => setMobileNavOpen(false)}
        />
      ) : null}

      <div className="sidebar-wrapper">
        <Sidebar
          mobileOpen={mobileNavOpen}
          onMobileClose={() => setMobileNavOpen(false)}
        />
      </div>

      <div className="main-content">
        <ImpersonationBanner />
        <Topbar
          currentPage={currentPageLabel}
          onLogout={handleLogout}
          user={user}
          onMobileMenuOpen={() => setMobileNavOpen(true)}
        />

        <div className="content-area">
          <RequireCompanyModule>
            <Outlet key={perimetre} />
          </RequireCompanyModule>
        </div>
      </div>
    </div>
  );
}
