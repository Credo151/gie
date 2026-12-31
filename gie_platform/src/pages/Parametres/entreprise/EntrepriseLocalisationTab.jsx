import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import LoadingState from "../../../components/ui/LoadingState";
import { getEntrepriseLocations } from "../../../services/entrepriseService";
import { geocodeLocation } from "../../../utils/geocode";
import { countryDisplayLabel } from "../../../utils/countryFlag";

const TYPE_LABELS = {
  holding: "Siège",
  mother: "Entreprise mère",
  subsidiary: "Filiale",
  standalone: "Entreprise",
};

const PRECISION_HINTS = {
  ville: "Position approximative (ville)",
  pays: "Position approximative (pays)",
};

const DEFAULT_CENTER = [7.54, -5.55];

const redPin = L.divIcon({
  className: "pe-map-pin",
  html: `<svg viewBox="0 0 24 36" width="28" height="42" aria-hidden="true">
    <path d="M12 0C5.4 0 0 5.3 0 11.9 0 20.8 12 36 12 36s12-15.2 12-24.1C24 5.3 18.6 0 12 0z" fill="#EA4335" stroke="#B31412" stroke-width="1"/>
    <circle cx="12" cy="12" r="4.3" fill="#B31412"/>
  </svg>`,
  iconSize: [28, 42],
  iconAnchor: [14, 42],
  popupAnchor: [0, -38],
});

function fullAddress(loc) {
  return [loc.address, loc.city, countryDisplayLabel(loc.country) || loc.country]
    .filter((v) => String(v || "").trim())
    .join(", ");
}

function FitToMarkers({ points }) {
  const map = useMap();
  const signature = points.map((p) => `${p.lat},${p.lng}`).join("|");
  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 13);
      return;
    }
    map.fitBounds(
      points.map((p) => [p.lat, p.lng]),
      { padding: [48, 48], maxZoom: 13 },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, signature]);
  return null;
}

function FlyTo({ target }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo([target.lat, target.lng], Math.max(map.getZoom(), 13), { duration: 0.6 });
  }, [map, target]);
  return null;
}

export default function EntrepriseLocalisationTab() {
  const [locations, setLocations] = useState([]);
  const [coords, setCoords] = useState({});
  const [loading, setLoading] = useState(true);
  const [geocoding, setGeocoding] = useState(false);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const markerRefs = useRef({});

  useEffect(() => {
    let cancelled = false;
    getEntrepriseLocations()
      .then((list) => {
        if (!cancelled) setLocations(Array.isArray(list) ? list : []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const withAddress = locations.filter((loc) => fullAddress(loc));
    if (!withAddress.length) return undefined;
    const controller = new AbortController();
    setGeocoding(true);
    (async () => {
      for (const loc of withAddress) {
        try {
          const point = await geocodeLocation(loc, { signal: controller.signal });
          if (controller.signal.aborted) return;
          setCoords((prev) => ({ ...prev, [loc.id]: point }));
        } catch {
          if (controller.signal.aborted) return;
          setCoords((prev) => ({ ...prev, [loc.id]: null }));
        }
      }
      if (!controller.signal.aborted) setGeocoding(false);
    })();
    return () => controller.abort();
  }, [locations]);

  const points = useMemo(
    () =>
      locations
        .filter((loc) => coords[loc.id])
        .map((loc) => ({ ...coords[loc.id], loc })),
    [locations, coords],
  );

  const selectedPoint = points.find((p) => String(p.loc.id) === String(selectedId)) || null;

  useEffect(() => {
    if (selectedPoint) markerRefs.current[selectedPoint.loc.id]?.openPopup();
  }, [selectedPoint]);

  return (
    <div className="pe-localisation">
      <div className="pe-section-head">
        <h2 className="pe-section-title">Localisation</h2>
        {geocoding ? <span className="pe-map-status">Placement des adresses…</span> : null}
      </div>

      {error ? <p className="pe-form-error">{error}</p> : null}

      {loading ? (
        <LoadingState label="Chargement des adresses…" />
      ) : (
        <div className="pe-map-layout">
          <div className="pe-map-card">
            <MapContainer
              center={DEFAULT_CENTER}
              zoom={6}
              scrollWheelZoom
              className="pe-map"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {points.map(({ lat, lng, precision, loc }) => (
                <Marker
                  key={loc.id}
                  position={[lat, lng]}
                  icon={redPin}
                  ref={(ref) => {
                    if (ref) markerRefs.current[loc.id] = ref;
                  }}
                  eventHandlers={{ click: () => setSelectedId(loc.id) }}
                >
                  <Popup>
                    <div className="pe-map-popup">
                      <strong>{loc.name}</strong>
                      <span className="pe-map-popup__type">
                        {TYPE_LABELS[loc.companyType] || "Entreprise"}
                        {loc.motherName ? ` · ${loc.motherName}` : ""}
                      </span>
                      <span>{fullAddress(loc)}</span>
                      {loc.phone ? <span>{loc.phone}</span> : null}
                      {PRECISION_HINTS[precision] ? (
                        <em>{PRECISION_HINTS[precision]}</em>
                      ) : null}
                    </div>
                  </Popup>
                </Marker>
              ))}
              <FitToMarkers points={points} />
              <FlyTo target={selectedPoint} />
            </MapContainer>
          </div>

          <aside className="pe-map-list" aria-label="Adresses">
            <p className="pe-map-list__title">
              {locations.length} implantation{locations.length > 1 ? "s" : ""}
            </p>
            {locations.map((loc) => {
              const address = fullAddress(loc);
              const point = coords[loc.id];
              const located = Boolean(point);
              const pending = address && !(loc.id in coords);
              return (
                <button
                  key={loc.id}
                  type="button"
                  className={`pe-map-item${String(selectedId) === String(loc.id) ? " is-selected" : ""}`}
                  onClick={() => setSelectedId(loc.id)}
                  disabled={!located}
                >
                  <span className={`pe-map-item__dot${located ? "" : " is-off"}`} aria-hidden />
                  <span className="pe-map-item__body">
                    <span className="pe-map-item__name">
                      {loc.name}
                      {loc.isCurrent ? <span className="pe-map-item__badge">Vous</span> : null}
                    </span>
                    <span className="pe-map-item__type">
                      {TYPE_LABELS[loc.companyType] || "Entreprise"}
                      {loc.motherName ? ` · ${loc.motherName}` : ""}
                    </span>
                    <span className="pe-map-item__address">
                      {address || "Adresse non renseignée"}
                    </span>
                    {pending ? (
                      <span className="pe-map-item__hint">Recherche de la position…</span>
                    ) : address && !located ? (
                      <span className="pe-map-item__hint">Adresse introuvable sur la carte</span>
                    ) : PRECISION_HINTS[point?.precision] ? (
                      <span className="pe-map-item__hint">{PRECISION_HINTS[point.precision]}</span>
                    ) : null}
                  </span>
                </button>
              );
            })}
            <p className="pe-map-list__footer">
              Les adresses viennent de la fiche de chaque entité (onglet Info entreprise).
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}
