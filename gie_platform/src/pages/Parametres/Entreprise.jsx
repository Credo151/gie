import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import { ENTREPRISE_TABS } from "./entreprise/entrepriseMockData";
import EntrepriseInfoTab from "./entreprise/EntrepriseInfoTab";
import EntrepriseLocalisationTab from "./entreprise/EntrepriseLocalisationTab";
import EntrepriseCongesTab from "./entreprise/EntrepriseCongesTab";
import EntrepriseQuitusTab from "./entreprise/EntrepriseQuitusTab";
import ModulesGieDemande from "./entreprise/ModulesGieDemande";
import EntrepriseUtilisateursTab from "./entreprise/EntrepriseUtilisateursTab";
import EntrepriseRolesTab from "./entreprise/EntrepriseRolesTab";
import authService from "../../services/authService";
import { isCompanyAdmin } from "../../utils/authRedirect";
import "../../styles/parametres-entreprise.css";

const ADMIN_ONLY_TABS = new Set(["modules", "quitus", "utilisateurs", "roles"]);

function resolveInitialTab(tabParam, canManageTeam) {
  if (!tabParam) return "info";
  if (ADMIN_ONLY_TABS.has(tabParam) && !canManageTeam) return "info";
  if (ENTREPRISE_TABS.some((t) => t.id === tabParam)) return tabParam;
  return "info";
}

export default function Entreprise() {
  const [searchParams, setSearchParams] = useSearchParams();
  const canManageTeam = isCompanyAdmin(authService.getUser());
  const tabs = ENTREPRISE_TABS.filter((tab) => canManageTeam || !ADMIN_ONLY_TABS.has(tab.id));
  const [activeTab, setActiveTab] = useState(() =>
    resolveInitialTab(searchParams.get("tab"), canManageTeam),
  );

  useEffect(() => {
    const fromQuery = resolveInitialTab(searchParams.get("tab"), canManageTeam);
    setActiveTab(fromQuery);
  }, [searchParams, canManageTeam]);

  const selectTab = (tabId) => {
    setActiveTab(tabId);
    const next = new URLSearchParams(searchParams);
    if (tabId === "info") {
      next.delete("tab");
    } else {
      next.set("tab", tabId);
    }
    setSearchParams(next, { replace: true });
  };

  const breadcrumbItems = [
    { label: "Paramètres", to: "/admin/parametres/entreprise" },
    { label: "Entreprise", current: true },
  ];

  return (
    <div className="pe-page">
      <BreadcrumbTrail items={breadcrumbItems} />

      <nav className="pe-tabs" aria-label="Sections entreprise">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`pe-tab${isActive ? " is-active" : ""}`}
              onClick={() => selectTab(tab.id)}
              aria-current={isActive ? "page" : undefined}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      <div className="pe-tab-panel">
        {activeTab === "info" && (
          <EntrepriseInfoTab
            onGoToQuitus={
              canManageTeam ? () => selectTab("quitus") : undefined
            }
          />
        )}
        {activeTab === "localisation" && <EntrepriseLocalisationTab />}
        {activeTab === "conges" && <EntrepriseCongesTab />}
        {canManageTeam && activeTab === "modules" && <ModulesGieDemande />}
        {canManageTeam && activeTab === "quitus" && <EntrepriseQuitusTab />}
        {canManageTeam && activeTab === "utilisateurs" && <EntrepriseUtilisateursTab />}
        {canManageTeam && activeTab === "roles" && <EntrepriseRolesTab />}
      </div>
    </div>
  );
}
