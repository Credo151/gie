import React, { useState } from "react";
import { IconEdit } from "../icons/ProjectUiIcons";

export default function TaskDescriptionBlock({ description, onSave, locked }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(description || "");

  const startEdit = () => {
    if (locked) {
      window.alert("Projet verrouillé.");
      return;
    }
    setDraft(description || "");
    setEditing(true);
  };

  const save = async () => {
    await onSave?.(draft.trim());
    setEditing(false);
  };

  return (
    <section className="task-desc-block">
      <div className="task-desc-block__head">
        <h3 className="task-desc-block__title">Description</h3>
        {!editing ? (
          <button type="button" className="task-desc-block__edit" onClick={startEdit}>
            <IconEdit />
            Modifier
          </button>
        ) : null}
      </div>
      {editing ? (
        <div style={{ display: "grid", gap: 8 }}>
          <textarea
            className="nouvelle-projet-modal__textarea"
            rows={4}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoFocus
          />
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn-outline" onClick={() => setEditing(false)}>
              Annuler
            </button>
            <button type="button" className="btn-primary" onClick={save}>
              Enregistrer
            </button>
          </div>
        </div>
      ) : (
        <p className="task-desc-block__text">{description || "Aucune description."}</p>
      )}
    </section>
  );
}
