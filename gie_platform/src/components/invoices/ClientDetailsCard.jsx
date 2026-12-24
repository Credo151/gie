import React from "react";

/**
 * Bloc « Détails du client » — disposition grille 2×2 + entrepôt (maquette).
 *
 * @param {Object} props
 * @param {Object | null} props.client
 * @param {{ title?: string, nom?: string, adresse?: string, telephone?: string, email?: string, entrepot?: string }} [props.labels]
 * @param {{ id: string, label: string }[]} [props.entrepotOptions]
 * @param {string} [props.entrepotId] Entrepôt de la facture (celui du client par défaut).
 * @param {(entrepotId: string) => void} [props.onEntrepotChange]
 */
export function ClientDetailsCard({
  client,
  labels = {},
  entrepotOptions = [],
  entrepotId = "",
  onEntrepotChange,
}) {
  if (!client) return null;

  const {
    title = "Détails du client",
    nom = "Nom du client",
    adresse = "Adresse du client",
    telephone = "Téléphone du client",
    email = "Adresse e-mail du client",
    entrepot = "Entrepôt",
  } = labels;

  return (
    <div className="nouvelle-facture-client-details">
      <h3 className="nouvelle-facture-client-details-title">{title}</h3>

      <hr className="nouvelle-facture-client-details-sep" aria-hidden="true" />

      <div className="nouvelle-facture-client-details-grid">
        <div className="nouvelle-facture-client-details-field">
          <span className="nouvelle-facture-client-details-label">{nom}</span>
          <span className="nouvelle-facture-client-details-value">{client.nom || "—"}</span>
        </div>
        <div className="nouvelle-facture-client-details-field">
          <span className="nouvelle-facture-client-details-label">{adresse}</span>
          <span className="nouvelle-facture-client-details-value">{client.adresse || "—"}</span>
        </div>
        <div className="nouvelle-facture-client-details-field">
          <span className="nouvelle-facture-client-details-label">{telephone}</span>
          <span className="nouvelle-facture-client-details-value">{client.telephone || "—"}</span>
        </div>
        <div className="nouvelle-facture-client-details-field">
          <span className="nouvelle-facture-client-details-label">{email}</span>
          <span className="nouvelle-facture-client-details-value">{client.email || "—"}</span>
        </div>
      </div>

      <hr className="nouvelle-facture-client-details-sep" aria-hidden="true" />

      <div className="nouvelle-facture-client-details-entrepot">
        <span className="nouvelle-facture-client-details-entrepot-heading">{entrepot}</span>
        <div className="nouvelle-facture-client-details-select-wrap">
          <select
            className="nouvelle-facture-client-details-select"
            value={entrepotId}
            onChange={(e) => onEntrepotChange?.(e.target.value)}
            aria-label={entrepot}
          >
            {entrepotOptions.length === 0 ? (
              <option value="">{entrepotId || "—"}</option>
            ) : (
              <>
                <option value="">—</option>
                {entrepotId && !entrepotOptions.some((o) => o.id === entrepotId) && (
                  <option value={entrepotId}>{entrepotId}</option>
                )}
                {entrepotOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </>
            )}
          </select>
        </div>
      </div>
    </div>
  );
}
