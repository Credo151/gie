import React from "react";
import { Outlet } from "react-router-dom";
import "../../styles/mon-espace-rh.css";
import "../../styles/rh-form-controls.css";
import "../../styles/crm.css";
import "../../styles/rh-detail-employe.css";
import "../../styles/rh-paie.css";
import "../../styles/rh-conges.css";

export default function MonEspaceRhIndex() {
  return (
    <div className="mon-espace-rh-page">
      <Outlet />
    </div>
  );
}
