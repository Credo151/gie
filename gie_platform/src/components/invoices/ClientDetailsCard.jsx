import React, { useEffect, useState } from "react";
import { Check, Pencil, X } from "lucide-react";

const CHAMPS_MODIFIABLES = ["nom", "adresse", "telephone", "email"];

function brouillonDepuis(client) {
  return Object.fromEntries(
    CHAMPS_MODIFIABLES.map((key) => [key, String(client?.[key] ?? "")]),
  );
}

/**
 * Bloc « Détails du client » — disposition grille 2×2 + entrepôt (maquette).
 * Le crayon permet de corriger la fiche client sans quitter la facture.
 *
 * @param {Object} props
 * @param {Object | null} props.client
 * @param {{ title?: string, nom?: string, adresse?: string, telephone?: string, email?: string, entrepot?: string }} [props.labels]
 * @param {{ id: string, label: string }[]} [props.entrepotOptions]
 * @param {string} [props.entrepotId] Entrepôt de la facture (celui du client par défaut).
 * @param {(entrepotId: string) => void} [props.onEntrepotChange]
 * @param {(patch: { nom: string, adresse: string, telephone: string, email: string }) => Promise<void>} [props.onSaveClient]
 *   Enregistre la fiche client ; sans cette prop, le crayon est masqué.
 */
export function ClientDetailsCard({
  client,
  labels = {},
  entrepotOptions = [],
  entrepotId = "",
  onEntrepotChange,
  onSaveClient,
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => brouillonDepuis(client));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setEditing(false);
    setError("");
    setDraft(brouillonDepuis(client));
  }, [client]);

  if (!client) return null;

  const {
    title = "Détails du client",
    nom = "Nom du client",
    adresse = "Adresse du client",
    telephone = "Téléphone du client",
    email = "Adresse e-mail du client",
    entrepot = "Entrepôt",
  } = labels;

  const champs = [
    { key: "nom", label: nom, type: "text" },
    { key: "adresse", label: adresse, type: "text" },
    { key: "telephone", label: telephone, type: "tel" },
    { key: "email", label: email, type: "email" },
  ];

  const annuler = () => {
    setDraft(brouillonDepuis(client));
    setError("");
    setEditing(false);
  };

  const enregistrer = async () => {
    if (saving) return;
    const patch = Object.fromEntries(
      CHAMPS_MODIFIABLES.map((key) => [key, draft[key].trim()]),
    );
    if (!patch.nom) {
      setError("Le nom du client est requis.");
      return;
    }
    if (patch.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patch.email)) {
      setError("Adresse e-mail invalide.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSaveClient(patch);
      setEditing(false);
    } catch (err) {
      setError(err.message || "Impossible d'enregistrer le client.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="nouvelle-facture-client-details">
      <div className="nouvelle-facture-client-details-head">
        <h3 className="nouvelle-facture-client-details-title">{title}</h3>
        {onSaveClient ? (
          editing ? (
            <div className="nouvelle-facture-client-details-actions">
              <button
                type="button"
                className="nouvelle-facture-client-details-icon-btn"
                onClick={annuler}
                disabled={saving}
                title="Annuler"
                aria-label="Annuler la modification du client"
              >
                <X size={16} aria-hidden />
              </button>
              <button
                type="button"
                className="nouvelle-facture-client-details-icon-btn nouvelle-facture-client-details-icon-btn--primary"
                onClick={enregistrer}
                disabled={saving}
                title="Enregistrer"
                aria-label="Enregistrer le client"
              >
                <Check size={16} aria-hidden />
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="nouvelle-facture-client-details-icon-btn"
              onClick={() => setEditing(true)}
              title="Modifier le client"
              aria-label="Modifier les informations du client"
            >
              <Pencil size={15} aria-hidden />
            </button>
          )
        ) : null}
      </div>

      <hr className="nouvelle-facture-client-details-sep" aria-hidden="true" />

      <div className="nouvelle-facture-client-details-grid">
        {champs.map((champ) => (
          <div key={champ.key} className="nouvelle-facture-client-details-field">
            {editing ? (
              <label className="nouvelle-facture-client-details-label" htmlFor={`nf-client-${champ.key}`}>
                {champ.label}
              </label>
            ) : (
              <span className="nouvelle-facture-client-details-label">{champ.label}</span>
            )}
            {editing ? (
              <input
                id={`nf-client-${champ.key}`}
                type={champ.type}
                className="nouvelle-facture-client-details-input"
                value={draft[champ.key]}
                onChange={(e) => setDraft((d) => ({ ...d, [champ.key]: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    enregistrer();
                  }
                  if (e.key === "Escape") annuler();
                }}
                disabled={saving}
              />
            ) : (
              <span className="nouvelle-facture-client-details-value">
                {client[champ.key] || "—"}
              </span>
            )}
          </div>
        ))}
      </div>
      {error ? (
        <p className="nouvelle-facture-client-details-error" role="alert">
          {error}
        </p>
      ) : null}

      <hr className="nouvelle-facture-client-details-sep" aria-hidden="true" />

      <div className="nouvelle-facture-client-details-entrepot">
        <span className="nouvelle-facture-client-details-entrepot-heading">{entrepot}</span>
        {entrepotOptions.length === 0 && !entrepotId ? (
          <p className="nouvelle-facture-client-details-empty">
            Aucun entrepôt renseigné - à créer dans Gestion produits › Entrepôts (facultatif).
          </p>
        ) : (
          <div className="nouvelle-facture-client-details-select-wrap">
            <select
              className="nouvelle-facture-client-details-select"
              value={entrepotId}
              onChange={(e) => onEntrepotChange?.(e.target.value)}
              aria-label={entrepot}
            >
              <option value="">—</option>
              {entrepotId && !entrepotOptions.some((o) => o.id === entrepotId) && (
                <option value={entrepotId}>{entrepotId}</option>
              )}
              {entrepotOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </div>
  );
}
