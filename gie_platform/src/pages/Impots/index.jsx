import React from "react";
import { Outlet } from "react-router-dom";
import "../../styles/ressources-humaines.css";

/** Conteneur du module Impôts (sous-pages via Outlet, comme RH). */
export default function ImpotsIndex() {
  return (
    <div className="ressources-humaines-page impots-page">
      <Outlet />
    </div>
  );
}
