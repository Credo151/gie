import React from "react";
import { Navigate } from "react-router-dom";
import EntrepriseUtilisateursTab from "../Parametres/entreprise/EntrepriseUtilisateursTab";
import authService from "../../services/authService";
import { canManageCompanyUsers } from "../../constants/companyTypes";
import "../../styles/parametres-entreprise.css";
import "../../styles/organisation.css";
import "../../styles/acces.css";

export default function GestionUtilisateurs() {
  const user = authService.getUser();
  if (!canManageCompanyUsers(user)) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  return (
    <div className="pe-page acces-page">
      <EntrepriseUtilisateursTab />
    </div>
  );
}
