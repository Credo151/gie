import React from "react";
import { Outlet } from "react-router-dom";
import "../../styles/administrations.css";

export default function ParametresIndex() {
  return (
    <div className="parametres-page">
      <Outlet />
    </div>
  );
}
