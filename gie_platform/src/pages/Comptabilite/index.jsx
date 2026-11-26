import React from "react";
import { Outlet } from "react-router-dom";
import "../../styles/ressources-humaines.css";
import "../../styles/comptabilite.css";

/** Conteneur du module Comptabilité (comme RH : Outlet pour les sous-pages). */
export default function ComptabiliteIndex() {
  return (
    <div className="ressources-humaines-page comptabilite-page">
      <Outlet />
    </div>
  );
}
