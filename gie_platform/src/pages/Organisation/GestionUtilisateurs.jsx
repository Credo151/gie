import React from "react";
import { Navigate } from "react-router-dom";
import EntrepriseUtilisateursTab from "../Parametres/entreprise/EntrepriseUtilisateursTab";
import authService from "../../services/authService";
import { isCompanyAdmin } from "../../utils/authRedirect";
import { canManageNominations } from "../../constants/companyTypes";
import "../../styles/parametres-entreprise.css";
import "../../styles/organisation.css";
import "../../styles/acces.css";

export default function GestionUtilisateurs() {
  const user = authService.getUser();
  if (!isCompanyAdmin(user) && !canManageNominations(user)) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  return (
    <div className="pe-page acces-page">
      <EntrepriseUtilisateursTab />
    </div>
  );
}
