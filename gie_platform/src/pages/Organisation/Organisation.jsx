import React from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import authService from "../../services/authService";
import {
  canConsultAccessCatalog,
  canManageCompanyUsers,
  canOpenOrganisation,
  canViewActivityJournal,
} from "../../constants/companyTypes";

/** Ancienne adresse à onglets : chaque ancien onglet a maintenant sa page. */
export default function Organisation() {
  const user = authService.getUser();
  const [searchParams] = useSearchParams();
  const tab = searchParams.get("tab");

  if (!canOpenOrganisation(user)) {
    return <Navigate to="/admin/dashboard" replace />;
  }
  if (tab === "roles" && canConsultAccessCatalog(user)) {
    return <Navigate to="/admin/gestion-roles" replace />;
  }
  if (tab === "journal") {
    return canViewActivityJournal(user)
      ? <Navigate to="/admin/journal-activite" replace />
      : <Navigate to="/admin/dashboard" replace />;
  }
  if (canManageCompanyUsers(user)) {
    return <Navigate to="/admin/gestion-utilisateurs" replace />;
  }
  if (canViewActivityJournal(user)) {
    return <Navigate to="/admin/journal-activite" replace />;
  }
  return <Navigate to="/admin/dashboard" replace />;
}
