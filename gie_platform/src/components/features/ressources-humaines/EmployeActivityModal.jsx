import React, { useEffect, useMemo, useState } from "react";
import SurfaceModal from "../../ui/SurfaceModal";
import LoadingState from "../../ui/LoadingState";
import { getEmployeActivity } from "../../../services/employesService";
import "../../../styles/acces.css";
import "../../../styles/organisation.css";
import "../../../styles/parametres-entreprise.css";
import "../../../styles/rh-nouvel-employe.css";

const ACTIVITY_TYPES = {
  appointment_created: "Nomination",
  appointment_updated: "Nomination",
  appointment_deleted: "Nomination",
  employee_assignment_created: "Affectation",
  employee_assignment_deleted: "Affectation",
  employee_permissions_updated: "Permission",
  account_created: "Compte",
  account_updated: "Compte",
  account_status: "Compte",
  password_reset: "Compte",
  password_changed: "Compte",
  password_reset_requested: "Compte",
  password_set_from_invite: "Compte",
  email_change_requested: "Compte",
  company_role_created: "Rôle",
  company_role_updated: "Rôle",
  company_permission_created: "Permission",
  company_permission_deleted: "Permission",
  impersonation_started: "Accès",
  impersonation_stopped: "Accès",
};

function parseDate(value) {
  if (!value) return null;
  const text = String(value).trim();
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text)
    ? text.replace(" ", "T")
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
  return String(name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

function typeLabel(type) {
  return ACTIVITY_TYPES[type] || "Autre";
}

export default function EmployeActivityModal({ employe, onClose }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!employe) return undefined;
    let cancelled = false;
    setLoading(true);
    setError("");
    getEmployeActivity(employe.id)
      .then((rows) => {
        if (!cancelled) setItems(Array.isArray(rows) ? rows : []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || "Impossible de charger l'activité.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [employe]);

  const groups = useMemo(() => {
    const map = new Map();
    items.forEach((item) => {
      const date = parseDate(item.createdAt);
      const day = date ? formatDay(date) : "Date inconnue";
      if (!map.has(day)) map.set(day, []);
      map.get(day).push({ ...item, date });
    });
    return [...map.entries()].map(([day, rows]) => ({ day, rows }));
  }, [items]);

  if (!employe) return null;

  return (
    <SurfaceModal
      open
      onClose={onClose}
      className="products-modal--center pe-edit-modal employe-activity-modal"
      ariaLabel={`Activity logs de ${employe.fullName}`}
    >
      <header className="employe-activity-head">
        <div>
          <h3 className="pe-edit-modal__title">Activity logs</h3>
          <p>
            {employe.fullName}
            {employe.matricule ? ` · ${employe.matricule}` : ""}
          </p>
        </div>
        {!loading && !error ? (
          <span className="employe-activity-count">
            {items.length} événement{items.length > 1 ? "s" : ""}
          </span>
        ) : null}
      </header>

      {loading ? <LoadingState label="Chargement de l'activité…" /> : null}
      {error ? <p className="pe-form-error">{error}</p> : null}
      {!loading && !error && items.length === 0 ? (
        <p className="employe-activity-empty">Aucune activité enregistrée pour cet employé.</p>
      ) : null}

      {!loading && groups.length > 0 ? (
        <div className="employe-activity-scroll">
          {groups.map((group) => (
            <section key={group.day} className="employe-activity-day">
              <h4>{group.day}</h4>
              <ol>
                {group.rows.map((item) => {
                  const label = typeLabel(item.type);
                  return (
                    <li key={item.id}>
                      <time dateTime={item.createdAt || undefined}>
                        {item.date ? formatTime(item.date) : "—"}
                      </time>
                      <span className={`journal-badge journal-badge--${label.toLowerCase()}`}>
                        {label}
                      </span>
                      <div className="employe-activity-body">
                        <strong>{item.label}</strong>
                        {item.detail ? <p>{item.detail}</p> : null}
                      </div>
                      <div className="employe-activity-actor" title={item.actorName || "Auteur inconnu"}>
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
      ) : null}

      <div className="pe-edit-form__actions">
        <button type="button" className="pe-btn pe-btn--ghost" onClick={onClose}>
          Fermer
        </button>
      </div>
    </SurfaceModal>
  );
}
