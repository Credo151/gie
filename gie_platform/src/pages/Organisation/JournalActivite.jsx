import React, { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { Search } from "lucide-react";
import LoadingState from "../../components/ui/LoadingState";
import authService from "../../services/authService";
import {
  HOLDING,
  MOTHER,
  canViewActivityJournal,
  ownCompanyName,
} from "../../constants/companyTypes";
import { getOrganisationJournal } from "../../services/organisationService";
import "../../styles/parametres-entreprise.css";
import "../../styles/acces.css";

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
  company_role_created: "Rôle",
  company_role_updated: "Rôle",
  company_role_deleted: "Rôle",
  company_permission_created: "Permission",
  company_permission_deleted: "Permission",
  company_permission_catalog_updated: "Permission",
  employee_permissions_updated: "Permission",
  account_deleted: "Compte",
  email_change_requested: "Compte",
  password_changed: "Compte",
  password_reset_requested: "Compte",
  password_set_from_invite: "Compte",
  subsidiary_admin_email_change_requested: "Compte",
  impersonation_started: "Accès",
  impersonation_stopped: "Accès",
};

function parseDate(value) {
  if (!value) return null;
  const text = String(value).trim();
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text)
    ? `${text.replace(" ", "T")}Z`
    : text;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDay(date) {
  return date.toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatTime(date) {
  return date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

function initials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "?";
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

function scopeLabel(user) {
  if (user?.companyType === HOLDING) return "Les actions de tout le groupe";
  if (user?.appointment) return "Les actions de votre périmètre";
  if (user?.companyType === MOTHER) return `Les actions de ${ownCompanyName(user)} et de ses filiales`;
  return `Les actions de ${ownCompanyName(user)}`;
}

export default function JournalActivite() {
  const user = authService.getUser();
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
    const seen = [];
    for (const item of items) {
      const label = JOURNAL_TYPES[item.type] || "Autre";
      if (!seen.includes(label)) seen.push(label);
    }
    return seen;
  }, [items]);

  const groups = useMemo(() => {
    const query = recherche.trim().toLowerCase();
    const filtered = items.filter((item) => {
      const typeLabel = JOURNAL_TYPES[item.type] || "Autre";
      if (filtreType && typeLabel !== filtreType) return false;
      if (!query) return true;
      return [item.label, item.detail, item.actorName, typeLabel]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
    const buckets = [];
    for (const item of filtered) {
      const date = parseDate(item.createdAt);
      const day = date ? formatDay(date) : "Date inconnue";
      const last = buckets[buckets.length - 1];
      if (!last || last.day !== day) buckets.push({ day, items: [item] });
      else last.items.push(item);
    }
    return buckets;
  }, [items, recherche, filtreType]);

  if (!canViewActivityJournal(user)) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  return (
    <div className="pe-page acces-page">
      <div className="journal-page">
        <header className="journal-head">
          <div>
            <h2 className="pe-section-title">Journal d&apos;activité</h2>
            <p className="org-section-intro">
              {`${scopeLabel(user)}, regroupées par jour, de la plus récente à la plus ancienne.`}
            </p>
          </div>
          {!loading && items.length ? (
            <p className="journal-count">
              {items.length} événement{items.length > 1 ? "s" : ""}
            </p>
          ) : null}
        </header>

        <div className="journal-toolbar">
          <label className="journal-search">
            <Search className="size-4" aria-hidden />
            <span className="sr-only">Rechercher</span>
            <input
              type="search"
              value={recherche}
              onChange={(event) => setRecherche(event.target.value)}
              placeholder="Rechercher un événement ou un auteur"
            />
          </label>
          <div className="journal-filters" role="group" aria-label="Filtrer par type">
            <button
              type="button"
              className={filtreType === "" ? "is-active" : ""}
              onClick={() => setFiltreType("")}
            >
              Tous
            </button>
            {types.map((type) => (
              <button
                key={type}
                type="button"
                className={filtreType === type ? "is-active" : ""}
                onClick={() => setFiltreType(type)}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        {error ? <p className="pe-form-error">{error}</p> : null}

        {loading ? (
          <LoadingState label="Chargement du journal…" />
        ) : items.length === 0 ? (
          <div className="journal-empty">
            <p>Aucune activité enregistrée pour le moment.</p>
          </div>
        ) : groups.length === 0 ? (
          <div className="journal-empty">
            <p>Aucun événement ne correspond à la recherche.</p>
          </div>
        ) : (
          <div className="journal-groups">
            {groups.map((group) => (
              <section key={group.day} className="journal-day">
                <h3>{group.day}</h3>
                <ol>
                  {group.items.map((item) => {
                    const date = parseDate(item.createdAt);
                    const typeLabel = JOURNAL_TYPES[item.type] || "Autre";
                    return (
                      <li key={item.id} className="journal-item">
                        <time dateTime={item.createdAt || undefined}>
                          {date ? formatTime(date) : "—"}
                        </time>
                        <span className={`journal-badge journal-badge--${typeLabel.toLowerCase()}`}>
                          {typeLabel}
                        </span>
                        <div className="journal-item__body">
                          <strong>{item.label}</strong>
                          {item.detail ? <p>{item.detail}</p> : null}
                        </div>
                        <div className="journal-actor" title={item.actorName || "Auteur inconnu"}>
                          <span aria-hidden>{initials(item.actorName)}</span>
                          <em>{item.actorName || "Auteur inconnu"}</em>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
