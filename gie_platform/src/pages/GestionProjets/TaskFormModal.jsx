import React, { useEffect, useState } from "react";
import SurfaceModal from "../../components/ui/SurfaceModal";
import "../../styles/produits.css";

/**
 * Création / édition d'une tâche Kanban.
 */
export default function TaskFormModal({
  open,
  onClose,
  onSave,
  initial = null,
  defaultColumn = "todo",
  title = null,
}) {
  const isEdit = Boolean(initial?.id);
  const [draft, setDraft] = useState({
    title: "",
    description: "",
    priority: "Moyen",
    columnKey: "todo",
    deadline: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const rawDeadline = String(initial?.deadlineLine || "")
      .replace(/^Date limite\s*/i, "")
      .trim();
    setDraft({
      title: initial?.title || "",
      description: initial?.description || "",
      priority: initial?.priority || "Moyen",
      columnKey: initial?.columnKey || defaultColumn || "todo",
      deadline: rawDeadline,
    });
    setError("");
    setSaving(false);
  }, [open, initial, defaultColumn]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const taskTitle = String(draft.title || "").trim();
    if (!taskTitle) {
      setError("Le titre est requis.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const deadlineLine = draft.deadline.trim()
        ? `Date limite ${draft.deadline.trim().toUpperCase()}`
        : "";
      await onSave({
        title: taskTitle,
        description: draft.description.trim(),
        priority: draft.priority,
        columnKey: draft.columnKey,
        deadlineLine,
      });
      onClose();
    } catch (err) {
      setError(err?.message || "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      ariaLabel={title || (isEdit ? "Modifier la tâche" : "Nouvelle tâche")}
    >
      <div className="products-modal-header">
        <h3 className="products-modal-title">
          {title || (isEdit ? "Modifier la tâche" : "Nouvelle tâche")}
        </h3>
        <button type="button" className="products-modal-close" onClick={onClose} aria-label="Fermer">
          ✕
        </button>
      </div>
      <form className="product-edit-form" onSubmit={handleSubmit}>
        <div className="product-edit-fields">
          <label className="product-edit-field product-edit-field--full">
            <span>Titre</span>
            <input
              value={draft.title}
              onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
              required
              autoFocus
            />
          </label>
          <label className="product-edit-field product-edit-field--full">
            <span>Description</span>
            <textarea
              rows={3}
              value={draft.description}
              onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))}
            />
          </label>
          <label className="product-edit-field">
            <span>Priorité</span>
            <select
              className="crm-select"
              value={draft.priority}
              onChange={(e) => setDraft((p) => ({ ...p, priority: e.target.value }))}
            >
              <option value="Élevé">Élevé</option>
              <option value="Moyen">Moyen</option>
              <option value="Faible">Faible</option>
            </select>
          </label>
          <label className="product-edit-field">
            <span>Colonne</span>
            <select
              className="crm-select"
              value={draft.columnKey}
              onChange={(e) => setDraft((p) => ({ ...p, columnKey: e.target.value }))}
            >
              <option value="todo">À faire</option>
              <option value="doing">En cours</option>
              <option value="done">Terminé</option>
            </select>
          </label>
          <label className="product-edit-field product-edit-field--full">
            <span>Date limite (texte libre)</span>
            <input
              value={draft.deadline}
              onChange={(e) => setDraft((p) => ({ ...p, deadline: e.target.value }))}
              placeholder="Ex. 05 AVRIL 2026"
            />
          </label>
        </div>
        {error ? (
          <p className="admin-feedback" style={{ color: "#ed3c14" }}>
            {error}
          </p>
        ) : null}
        <div className="product-edit-actions">
          <button type="button" className="btn-outline" onClick={onClose} disabled={saving}>
            Annuler
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </form>
    </SurfaceModal>
  );
}
