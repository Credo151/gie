import React, { useCallback, useEffect, useState } from "react";
import SurfaceModal from "../../ui/SurfaceModal";
import ConfirmDangerModal from "../../ui/ConfirmDangerModal";
import PlusIcon from "../../icons/PlusIcon";
import {
  createEmployeeAssignment,
  deleteEmployeeAssignment,
  getEmployeeAssignments,
  updateEmployeeAssignment,
} from "../../../services/employeeAssignmentsService";
import "../../../styles/organisation.css";

const KINDS = [
  { value: "function", label: "Fonction" },
  { value: "task", label: "Tâche" },
  { value: "mission", label: "Mission" },
];

const STATUSES = [
  { value: "todo", label: "À faire" },
  { value: "doing", label: "En cours" },
  { value: "done", label: "Terminé" },
];

function formatDate(value) {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
}

function statusLabel(status) {
  return STATUSES.find((item) => item.value === status)?.label || status;
}

const emptyDraft = {
  kind: "task",
  title: "",
  description: "",
  dueDate: "",
  status: "todo",
};

export default function EmployeeAssignmentsCard({ employeeId, canAssign }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);

  const load = useCallback(async () => {
    const data = await getEmployeeAssignments(employeeId);
    setItems(Array.isArray(data) ? data : []);
  }, [employeeId]);

  useEffect(() => {
    setLoading(true);
    load()
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setDraft(emptyDraft);
    setError("");
    setOpen(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setDraft({
      kind: item.kind,
      title: item.title,
      description: item.description || "",
      dueDate: item.dueDate || "",
      status: item.status,
    });
    setError("");
    setOpen(true);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (editing) {
        await updateEmployeeAssignment(employeeId, editing.id, draft);
      } else {
        await createEmployeeAssignment(employeeId, draft);
      }
      setOpen(false);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rh-assign-card" aria-label="Tâches et missions">
      <div className="rh-assign-card__head">
        <div>
          <h3>Tâches et missions</h3>
          <p>Ce que l’administration a confié à cette personne. Elle le retrouve dans son espace.</p>
        </div>
        {canAssign ? (
          <button type="button" className="pe-btn pe-btn--add" onClick={openCreate}>
            <PlusIcon />
            Assigner
          </button>
        ) : null}
      </div>

      {error && !open ? <p className="pe-form-error">{error}</p> : null}

      {loading ? (
        <p className="org-section-intro">Chargement…</p>
      ) : items.length === 0 ? (
        <p className="org-section-intro">Aucune fonction, tâche ou mission assignée.</p>
      ) : (
        <ul className="rh-assign-list">
          {items.map((item) => (
            <li key={item.id} className="rh-assign-item">
              <div>
                <strong>{item.title}</strong>
                {item.description ? <p>{item.description}</p> : null}
                <div className="rh-assign-meta">
                  <span className="rh-assign-pill">{item.kindLabel}</span>
                  <span className={`rh-assign-pill rh-assign-pill--${item.status}`}>
                    {statusLabel(item.status)}
                  </span>
                  {item.dueDate ? <span className="rh-assign-pill">Échéance {formatDate(item.dueDate)}</span> : null}
                  {item.assignedByName ? (
                    <span className="rh-assign-pill">Par {item.assignedByName}</span>
                  ) : null}
                </div>
              </div>
              {canAssign ? (
                <div className="rh-assign-actions">
                  <button type="button" className="pe-btn pe-btn--ghost" onClick={() => openEdit(item)}>
                    Modifier
                  </button>
                  <button type="button" className="pe-btn pe-btn--ghost" onClick={() => setConfirm(item)}>
                    Retirer
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <SurfaceModal
        open={open}
        onClose={() => setOpen(false)}
        className="products-modal--center pe-edit-modal"
        ariaLabel={editing ? "Modifier l’affectation" : "Assigner une tâche"}
      >
        <h3 className="pe-edit-modal__title">{editing ? "Modifier l’affectation" : "Assigner"}</h3>
        <form className="pe-edit-form" onSubmit={submit}>
          <label className="pe-edit-form__field">
            <span>Type</span>
            <select
              className="crm-select"
              value={draft.kind}
              onChange={(e) => setDraft((prev) => ({ ...prev, kind: e.target.value }))}
            >
              {KINDS.map((kind) => (
                <option key={kind.value} value={kind.value}>
                  {kind.label}
                </option>
              ))}
            </select>
          </label>
          <label className="pe-edit-form__field">
            <span>Titre</span>
            <input
              value={draft.title}
              onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
              required
              maxLength={160}
              autoFocus
            />
          </label>
          <label className="pe-edit-form__field">
            <span>Description</span>
            <textarea
              rows={3}
              value={draft.description}
              onChange={(e) => setDraft((prev) => ({ ...prev, description: e.target.value }))}
            />
          </label>
          <div className="pe-edit-form__row">
            <label className="pe-edit-form__field">
              <span>Échéance</span>
              <input
                type="date"
                value={draft.dueDate}
                onChange={(e) => setDraft((prev) => ({ ...prev, dueDate: e.target.value }))}
              />
            </label>
            <label className="pe-edit-form__field">
              <span>Statut</span>
              <select
                className="crm-select"
                value={draft.status}
                onChange={(e) => setDraft((prev) => ({ ...prev, status: e.target.value }))}
              >
                {STATUSES.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {error ? <p className="pe-form-error">{error}</p> : null}
          <div className="pe-edit-form__actions">
            <button type="button" className="pe-btn pe-btn--ghost" onClick={() => setOpen(false)}>
              Annuler
            </button>
            <button type="submit" className="pe-btn pe-btn--primary" disabled={saving}>
              {saving ? "Enregistrement…" : editing ? "Enregistrer" : "Assigner"}
            </button>
          </div>
        </form>
      </SurfaceModal>

      <ConfirmDangerModal
        open={Boolean(confirm)}
        title="Retirer cette affectation ?"
        message={confirm ? `« ${confirm.title} » ne sera plus visible pour l’employé.` : ""}
        confirmLabel="Retirer"
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          try {
            await deleteEmployeeAssignment(employeeId, confirm.id);
            setConfirm(null);
            await load();
          } catch (err) {
            setConfirm(null);
            setError(err.message);
          }
        }}
      />
    </section>
  );
}
