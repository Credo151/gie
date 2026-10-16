import React, { useState } from "react";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import { ENTREPRISE_TABS } from "./entreprise/entrepriseMockData";
import EntrepriseInfoTab from "./entreprise/EntrepriseInfoTab";
import EntrepriseLocalisationTab from "./entreprise/EntrepriseLocalisationTab";
import EntrepriseUtilisateursTab from "./entreprise/EntrepriseUtilisateursTab";
import EntrepriseRolesTab from "./entreprise/EntrepriseRolesTab";
import authService from "../../services/authService";
import { isCompanyAdmin } from "../../utils/authRedirect";
import "../../styles/parametres-entreprise.css";

function TabArrow({ className = "" }) {
  return (
    <svg
      className={`pe-tab__arrow ${className}`.trim()}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M11.7501 5C12.2363 5 12.6305 5.39418 12.6305 5.88043V17.6196C12.6305 18.1058 12.2363 18.5 11.7501 18.5C11.2638 18.5 10.8696 18.1058 10.8696 17.6196V5.88043C10.8696 5.39418 11.2638 5 11.7501 5Z"
        fill="currentColor"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M5.25787 11.127C5.6017 10.7832 6.15917 10.7832 6.503 11.127L11.75 16.374L16.997 11.127C17.3408 10.7832 17.8983 10.7832 18.2421 11.127C18.586 11.4708 18.586 12.0283 18.2421 12.3721L12.3726 18.2417C12.0287 18.5855 11.4713 18.5855 11.1274 18.2417L5.25787 12.3721C4.91404 12.0283 4.91404 11.4708 5.25787 11.127Z"
        fill="currentColor"
      />
    </svg>
  );
}

const ADMIN_ONLY_TABS = new Set(["utilisateurs", "roles"]);

export default function Entreprise() {
  const [activeTab, setActiveTab] = useState("info");
  const canManageTeam = isCompanyAdmin(authService.getUser());
  const tabs = ENTREPRISE_TABS.filter((tab) => canManageTeam || !ADMIN_ONLY_TABS.has(tab.id));

  const breadcrumbItems = [
    { label: "Paramètres", to: "/parametres/entreprise" },
    { label: "Cross-channel" },
    { label: "Information sur entreprise", current: true },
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
              onClick={() => setActiveTab(tab.id)}
              aria-current={isActive ? "page" : undefined}
            >
              <TabArrow />
              <span className="pe-tab__label">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="pe-tab-panel">
        {activeTab === "info" && <EntrepriseInfoTab />}
        {activeTab === "localisation" && <EntrepriseLocalisationTab />}
        {canManageTeam && activeTab === "utilisateurs" && <EntrepriseUtilisateursTab />}
        {canManageTeam && activeTab === "roles" && <EntrepriseRolesTab />}
      </div>
    </div>
  );
}
