import React from "react";
import { Outlet } from "react-router-dom";
import "../../styles/crm.css";

export default function CRMIndex() {
  return (
    <div className="crm-page gestion-produits-page">
      <Outlet />
    </div>
  );
}
