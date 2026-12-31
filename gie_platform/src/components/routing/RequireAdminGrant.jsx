import React from "react";
import { Navigate } from "react-router-dom";
import authService from "../../services/authService";
import { canCompanyGrant, firstAdministrationsPath } from "../../utils/companyGrants";

export default function RequireAdminGrant({ grantKey, children }) {
  const user = authService.getUser();
  if (canCompanyGrant(user, grantKey, "consulter")) return children;
  return <Navigate to={firstAdministrationsPath(user)} replace />;
}
