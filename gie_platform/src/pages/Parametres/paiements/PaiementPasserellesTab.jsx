import React, { useEffect, useState } from "react";
import StatusPill from "../../../components/ui/StatusPill";
import GatewayBrandLogo from "./GatewayBrandLogo";
import { getKppayConfig } from "../../../services/kppayService";
import { PASSERELLE_HEBERGEE, PASSERELLE_INTEGREE } from "../../../utils/invoicePayment";

export default function PaiementPasserellesTab() {
  const [kppay, setKppay] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    getKppayConfig()
      .then((data) => {
        setKppay(data);
        setError("");
      })
      .catch(() => setError("Impossible de charger la passerelle KPPAY."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <p className="pp-gw-section__empty">Chargement de KPPAY…</p>;
  }

  if (error || !kppay) {
    return (
      <div className="pp-empty-state">
        <p>{error || "KPPAY n’est pas disponible."}</p>
        <p className="pp-empty-state__hint">
          La passerelle est configurée uniquement par l’administration GIE.
        </p>
      </div>
    );
  }

  return (
    <section className="pp-gw-section">
      <div className="pp-gw-grid">
        <article className="pp-gw-card">
          <GatewayBrandLogo name={kppay.nom} />
          <div className="pp-gw-card__body">
            <div className="pp-gw-card__top">
              <h4 className="pp-gw-card__name">{kppay.nom}</h4>
              <StatusPill
                status={kppay.statut === "Actif" ? "Actif" : "Inactif"}
                tone={kppay.statut === "Actif" ? "active" : "inactive"}
              />
            </div>
            <p className="pp-gw-card__canal">
              {kppay.hebergement === PASSERELLE_HEBERGEE
                ? PASSERELLE_HEBERGEE
                : PASSERELLE_INTEGREE}
              {" · "}
              {kppay.canal || "En ligne"}
            </p>
            <p className="pp-gw-card__devises">{kppay.devises || "—"}</p>
          </div>
        </article>
      </div>
    </section>
  );
}
