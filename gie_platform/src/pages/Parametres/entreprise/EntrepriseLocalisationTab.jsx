import React, { useMemo } from "react";
import PlusIcon from "../../../components/icons/PlusIcon";
import { getEntrepriseLocations } from "./entrepriseMockData";

function locationInitials(city) {
  return String(city || "")
    .trim()
    .slice(0, 2)
    .replace(/^./, (c) => c.toUpperCase());
}

export default function EntrepriseLocalisationTab() {
  const locations = useMemo(() => getEntrepriseLocations(), []);

  return (
    <div className="pe-localisation">
      <div className="pe-section-head">
        <h2 className="pe-section-title">Emplacements commerciaux</h2>
        <button type="button" className="pe-btn pe-btn--add">
          <PlusIcon />
          Nouvelle emplacement
        </button>
      </div>

      {locations.length === 0 ? (
        <div className="pe-empty-state">
          <p>Aucun emplacement commercial pour le moment.</p>
          <p className="pe-empty-state__hint">
            Les emplacements que vous ajouterez apparaîtront ici.
          </p>
        </div>
      ) : (
        <div className="pe-locations-grid">
          {locations.map((loc) => (
            <article key={loc.id} className="pe-location-card">
              <div className="pe-location-card__avatar" aria-hidden>
                {locationInitials(loc.city)}
              </div>
              <div className="pe-location-card__body">
                <div className="pe-location-card__top">
                  <div>
                    <h3 className="pe-location-card__city">{loc.city}</h3>
                    <p className="pe-location-card__subtitle">{loc.subtitle}</p>
                  </div>
                  <span
                    className={`pe-status-badge${loc.status === "Actif" ? " is-active" : " is-inactive"}`}
                  >
                    {loc.status}
                  </span>
                </div>
                <div className="pe-location-card__divider" />
                <p className="pe-location-card__manager">{loc.manager}</p>
                <p className="pe-location-card__phone">{loc.phone}</p>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
