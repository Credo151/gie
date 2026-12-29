import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  getMyAssignments,
  updateMyAssignmentStatus,
} from "../../services/employeePortalService";
import "../../styles/organisation.css";

const FILTERS = [
  { id: "open", label: "En cours" },
  { id: "done", label: "Terminées" },
  { id: "all", label: "Toutes" },
];

const STATUS_LABELS = {
  todo: "À faire",
  doing: "En cours",
  done: "Terminé",
};

function formatDate(value) {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
}

export default function MesMissionsRh() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("open");
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    const data = await getMyAssignments();
    setItems(Array.isArray(data) ? data : []);
  }, []);

  useEffect(() => {
    load()
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [load]);

  const visible = useMemo(() => {
    if (filter === "done") return items.filter((item) => item.status === "done");
    if (filter === "open") return items.filter((item) => item.status !== "done");
    return items;
  }, [items, filter]);

  const advance = async (item, status) => {
    setBusyId(item.id);
    setError("");
    try {
      await updateMyAssignmentStatus(item.id, status);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="employee-page employee-page--admin">
      <header className="employee-page__head">
        <div>
          <h1>Mes missions</h1>
          <p className="employee-page__intro">
            Les fonctions, tâches et missions que l’administration vous a confiées.
          </p>
        </div>
      </header>

      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`org-country-chip${filter === item.id ? " is-selected" : ""}`}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error ? <p className="pe-form-error">{error}</p> : null}

      {loading ? (
        <p className="employee-page-loading">Chargement…</p>
      ) : visible.length === 0 ? (
        <div className="employee-empty">
          <p>
            {filter === "done"
              ? "Aucune mission terminée pour le moment."
              : filter === "open" && items.length > 0
                ? "Aucune mission en cours."
                : "Rien ne vous a encore été assigné."}
          </p>
        </div>
      ) : (
        <div className="employee-mission-list">
          {visible.map((item) => (
            <article key={item.id} className="employee-mission-card">
              <h2>{item.title}</h2>
              {item.description ? <p>{item.description}</p> : null}
              <div className="rh-assign-meta">
                <span className="rh-assign-pill">{item.kindLabel}</span>
                <span className={`rh-assign-pill rh-assign-pill--${item.status}`}>
                  {STATUS_LABELS[item.status] || item.status}
                </span>
                {item.dueDate ? <span className="rh-assign-pill">Échéance {formatDate(item.dueDate)}</span> : null}
              </div>
              <div className="employee-mission-card__foot">
                <span className="org-section-intro">
                  {item.assignedByName ? `Assigné par ${item.assignedByName}` : "Assigné par l’administration"}
                </span>
                {item.status === "todo" ? (
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={busyId === item.id}
                    onClick={() => advance(item, "doing")}
                  >
                    Commencer
                  </button>
                ) : null}
                {item.status === "doing" ? (
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={busyId === item.id}
                    onClick={() => advance(item, "done")}
                  >
                    Marquer terminé
                  </button>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
