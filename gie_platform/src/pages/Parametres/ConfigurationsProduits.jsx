import React from "react";
import "../../styles/administrations.css";
import ComingSoonNotice from "../../components/ui/ComingSoonNotice";

export default function ConfigurationsProduits() {
  return (
    <div className="administrations-page">
      <div className="administrations-page-header">
        <h1>Configurations Produits</h1>
      </div>
      <div className="administrations-page-content">
        <ComingSoonNotice title="Configurations produits">
          Ce paramétrage est en cours de développement.
        </ComingSoonNotice>
      </div>
    </div>
  );
}
