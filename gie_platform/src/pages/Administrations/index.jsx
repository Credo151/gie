import React from "react";
import { Outlet } from "react-router-dom";
import "../../styles/administrations.css";

export default function AdministrationsIndex() {
  return (
    <div className="administrations-page">
      <Outlet />
    </div>
  );
}
