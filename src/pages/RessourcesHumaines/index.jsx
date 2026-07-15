import React from "react";
import { Outlet } from "react-router-dom";
import "../../styles/crm.css";
import "../../styles/produits.css";
import "../../styles/ressources-humaines.css";
import "../../styles/rh-employes.css";
import "../../styles/rh-nouvel-employe.css";
import "../../styles/rh-detail-employe.css";
import "../../styles/rh-departements.css";
import "../../styles/rh-nouveau-departement.css";
import "../../styles/rh-detail-departement.css";
import "../../styles/rh-paie.css";
import "../../styles/rh-presences.css";
import "../../styles/rh-conges.css";
import "../../styles/rh-form-controls.css";
import "../../styles/rh-recrutement.css";
import "../../styles/rh-documents.css";

export default function RessourcesHumainesIndex() {
  return (
    <div className="ressources-humaines-page gestion-produits-page">
      <Outlet />
    </div>
  );
}
