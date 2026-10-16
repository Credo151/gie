import React, { useEffect, useState } from "react";
import SurfaceModal from "../../components/ui/SurfaceModal";
import "../../styles/produits.css";
import "../../styles/gestion-projets.css";

function IconPersonPlus() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden className="nouvelle-projet-modal__person-icon">
      <circle cx="9" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.3" fill="none" />
      <path
        d="M3.5 18.5c0-3.5 3.2-6 5.5-6s5.5 2.5 5.5 6"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="16.5" cy="6" r="4.5" fill="#fff" stroke="currentColor" strokeWidth="1.2" />
      <path d="M16.5 4v4M14.5 6h4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

const CHIP_COLORS = ["#E8D4B8", "#C9D8F0", "#D8E8D4", "#E8D0E0", "#F0E0C4"];

function initialsFromName(name) {
  const p = name.trim().split(/\s+/).filter(Boolean);
  if (!p.length) return "?";
  if (p.length === 1) return p[0].slice(0, 2).toUpperCase();
  return (p[0][0] + p[p.length - 1][0]).toUpperCase();
}

/**
 * @param {{ open: boolean, onClose: () => void, onSave: (draft: { name: string, userStatus: string, deadline: string, description: string, members: Array<{ id: string, name: string }> }) => void }} props
 */
export default function NouveauProjetModal({ open, onClose, onSave }) {
  const [nomProjet, setNomProjet] = useState("");
  const [statutUtilisateur, setStatutUtilisateur] = useState("");
  const [dateLimite, setDateLimite] = useState("");
  const [membreQuery, setMembreQuery] = useState("");
  const [members, setMembers] = useState([]);
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (!open) return;
    setNomProjet("");
    setStatutUtilisateur("");
    setDateLimite("");
    setMembreQuery("");
    setMembers([]);
    setDescription("");
  }, [open]);

  const addMember = () => {
    const name = membreQuery.trim();
    if (!name) return;
    const id = `m-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setMembers((prev) => [
      ...prev,
      {
        id,
        name,
        photo: `https://i.pravatar.cc/64?u=${encodeURIComponent(name)}`,
      },
    ]);
    setMembreQuery("");
  };

  const removeMember = (id) => {
    setMembers((prev) => prev.filter((m) => m.id !== id));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const name = nomProjet.trim();
    if (!name) return;
    onSave({
      name,
      userStatus: statutUtilisateur.trim() || "Actif",
      deadline: dateLimite.trim() || new Date().toISOString().slice(0, 10),
      description: description.trim(),
      members,
    });
  };

  return (
    <SurfaceModal open={open} onClose={onClose} className="nouvelle-projet-modal" ariaLabel="Nouveau projet">
      <div className="nouvelle-projet-modal__header products-modal-header">
        <h2 className="products-modal-title nouvelle-projet-modal__title">Nouveau projet</h2>
        <button type="button" className="products-modal-close" onClick={onClose} aria-label="Fermer">
          ✕
        </button>
      </div>

      <form className="nouvelle-projet-modal__form" onSubmit={handleSubmit}>
        <label className="nouvelle-projet-modal__field">
          <span className="nouvelle-projet-modal__label">Nom projet</span>
          <input
            type="text"
            value={nomProjet}
            onChange={(e) => setNomProjet(e.target.value)}
            placeholder="..."
            className="nouvelle-projet-modal__input"
            autoComplete="off"
          />
        </label>

        <div className="nouvelle-projet-modal__row2">
          <label className="nouvelle-projet-modal__field">
            <span className="nouvelle-projet-modal__label">Statut de l&apos;utilisateur</span>
            <input
              type="text"
              value={statutUtilisateur}
              onChange={(e) => setStatutUtilisateur(e.target.value)}
              placeholder="..."
              className="nouvelle-projet-modal__input"
              autoComplete="off"
            />
          </label>
          <label className="nouvelle-projet-modal__field">
            <span className="nouvelle-projet-modal__label">Date limite</span>
            <input
              type="text"
              value={dateLimite}
              onChange={(e) => setDateLimite(e.target.value)}
              placeholder="..."
              className="nouvelle-projet-modal__input"
              autoComplete="off"
            />
          </label>
        </div>

        <div className="nouvelle-projet-modal__section">
          <label className="nouvelle-projet-modal__field nouvelle-projet-modal__field--members">
            <span className="nouvelle-projet-modal__label">Membres</span>
            <div className="nouvelle-projet-modal__members-input-wrap">
              <IconPersonPlus />
              <input
                type="text"
                value={membreQuery}
                onChange={(e) => setMembreQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addMember();
                  }
                }}
                placeholder="Ajouter des équipes"
                className="nouvelle-projet-modal__members-input"
                autoComplete="off"
              />
            </div>
          </label>
          {members.length > 0 ? (
            <div className="nouvelle-projet-modal__chips">
              {members.map((m, i) => (
                <div key={m.id} className="nouvelle-projet-modal__chip">
                  {m.photo ? (
                    <img className="nouvelle-projet-modal__chip-avatar-img" src={m.photo} alt="" />
                  ) : (
                    <span
                      className="nouvelle-projet-modal__chip-avatar"
                      style={{ background: CHIP_COLORS[i % CHIP_COLORS.length] }}
                    >
                      {initialsFromName(m.name)}
                    </span>
                  )}
                  <span className="nouvelle-projet-modal__chip-name" title={m.name.trim()}>
                    {m.name.trim() || "—"}
                  </span>
                  <button
                    type="button"
                    className="nouvelle-projet-modal__chip-remove"
                    onClick={() => removeMember(m.id)}
                    aria-label={`Retirer ${m.name}`}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <label className="nouvelle-projet-modal__field">
          <span className="nouvelle-projet-modal__label">Description</span>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="..."
            className="nouvelle-projet-modal__textarea"
            rows={5}
          />
        </label>

        <div className="nouvelle-projet-modal__footer">
          <button type="button" className="nouvelle-projet-modal__btn nouvelle-projet-modal__btn--cancel" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="nouvelle-projet-modal__btn nouvelle-projet-modal__btn--save" disabled={!nomProjet.trim()}>
            Enregistrer
          </button>
        </div>
      </form>
    </SurfaceModal>
  );
}
