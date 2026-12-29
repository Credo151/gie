import React, { useEffect, useMemo, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import LoadingState from "../../components/ui/LoadingState";
import EntrepriseUtilisateursTab from "../Parametres/entreprise/EntrepriseUtilisateursTab";
import EntrepriseRolesTab from "../Parametres/entreprise/EntrepriseRolesTab";
import authService from "../../services/authService";
import { isCompanyAdmin } from "../../utils/authRedirect";
import {
  canManageNominations,
  canOpenOrganisation,
} from "../../constants/companyTypes";
import { getOrganisationJournal } from "../../services/organisationService";
import "../../styles/parametres-entreprise.css";
import "../../styles/organisation.css";

const TABS = [
  { id: "utilisateurs", label: "Utilisateurs" },
  { id: "roles", label: "Rôles et permissions" },
  { id: "journal", label: "Journal d'activité" },
];

const JOURNAL_TYPES = {
  appointment_created: "Nomination",
  appointment_updated: "Nomination",
  appointment_deleted: "Nomination",
  employee_assignment_created: "Affectation",
  employee_assignment_deleted: "Affectation",
  account_created: "Compte",
  account_updated: "Compte",
  account_status: "Compte",
  password_reset: "Compte",
  company_created: "Entreprise",
  company_profile_updated: "Entreprise",
  subsidiary_updated: "Entreprise",
  subsidiary_deleted: "Entreprise",
};

function canSeeUsers(user) {
  return isCompanyAdmin(user) || canManageNominations(user);
}

function formatDateTime(value) {
  if (!value) return "—";
  const text = String(value).trim();
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text)
    ? `${text.replace(" ", "T")}Z`
    : text;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return text;
  return date.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function JournalPanel() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [recherche, setRecherche] = useState("");
  const [filtreType, setFiltreType] = useState("");

  useEffect(() => {
    getOrganisationJournal()
      .then((data) => setItems(Array.isArray(data) ? data : []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const types = useMemo(() => {
    const seen = new Map();
    for (const item of items) {
      const label = JOURNAL_TYPES[item.type] || item.type || "Autre";
      if (!seen.has(label)) seen.set(label, label);
    }
    return [...seen.values()];
  }, [items]);

  const filtered = useMemo(() => {
    const query = recherche.trim().toLowerCase();
    return items.filter((item) => {
      const typeLabel = JOURNAL_TYPES[item.type] || item.type || "Autre";
      if (filtreType && typeLabel !== filtreType) return false;
      if (!query) return true;
      const hay = [item.label, item.detail, item.actorName, typeLabel].filter(Boolean).join(" ").toLowerCase();
      return hay.includes(query);
    });
  }, [items, recherche, filtreType]);

  const columns = [
    { key: "createdAt", header: "Date", render: (row) => formatDateTime(row.createdAt) },
    {
      key: "type",
      header: "Type",
      render: (row) => JOURNAL_TYPES[row.type] || row.type || "—",
    },
    { key: "label", header: "Événement", render: (row) => row.label },
    { key: "detail", header: "Détail", render: (row) => row.detail || "—" },
    { key: "actorName", header: "Auteur", render: (row) => row.actorName || "—" },
  ];

  return (
    <div className="pe-table-section">
      <div className="pe-section-head">
        <div>
          <h2 className="pe-section-title">Journal d’activité</h2>
          <p className="org-section-intro">
            Les actions faites dans votre périmètre, du plus récent au plus ancien.
          </p>
        </div>
      </div>

      {!loading && items.length > 0 ? (
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <label className="relative min-w-0 flex-1 sm:max-w-xs">
            <span className="sr-only">Rechercher</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher un événement, un auteur…"
              className="box-border w-full rounded-md border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-[var(--brand-primary,#2563EB)] focus:ring-2 focus:ring-[var(--brand-primary,#2563EB)]/20"
            />
          </label>
          <select
            value={filtreType}
            onChange={(e) => setFiltreType(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[var(--brand-primary,#2563EB)] focus:ring-2 focus:ring-[var(--brand-primary,#2563EB)]/20"
            aria-label="Filtrer par type"
          >
            <option value="">Tous les types</option>
            {types.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {error ? <p className="pe-form-error">{error}</p> : null}

      {loading ? (
        <LoadingState label="Chargement du journal…" />
      ) : items.length === 0 ? (
        <div className="pe-empty-state">
          <p>Aucune activité enregistrée pour le moment.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="pe-empty-state">
          <p>Aucun événement ne correspond à la recherche.</p>
        </div>
      ) : (
        <ZebraDataTable columns={columns} rows={filtered} getRowKey={(row) => row.id} />
      )}
    </div>
  );
}

export default function Organisation() {
  const user = authService.getUser();
  const [searchParams, setSearchParams] = useSearchParams();

  const visibleTabs = TABS.filter((item) => {
    if (item.id === "utilisateurs") return canSeeUsers(user);
    if (item.id === "roles") return isCompanyAdmin(user);
    return canOpenOrganisation(user);
  });
  const requested = searchParams.get("tab");
  const tab = visibleTabs.some((item) => item.id === requested)
    ? requested
    : visibleTabs[0]?.id;

  if (!canOpenOrganisation(user)) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  if (requested === "nominations") {
    return <Navigate to="/admin/organisation" replace />;
  }

  return (
    <div className="pe-page">
      <BreadcrumbTrail
        items={[
          { label: "Utilisateurs et Permissions", to: "/admin/organisation" },
          { label: TABS.find((item) => item.id === tab)?.label, current: true },
        ]}
      />
      <nav className="pe-tabs" aria-label="Utilisateurs et Permissions">
        {visibleTabs.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`pe-tab${tab === item.id ? " is-active" : ""}`}
            onClick={() => setSearchParams(item.id === visibleTabs[0]?.id ? {} : { tab: item.id })}
          >
            {item.label}
          </button>
        ))}
      </nav>
      {tab === "utilisateurs" && canSeeUsers(user) ? <EntrepriseUtilisateursTab /> : null}
      {tab === "roles" && isCompanyAdmin(user) ? <EntrepriseRolesTab /> : null}
      {tab === "journal" ? <JournalPanel /> : null}
    </div>
  );
}
