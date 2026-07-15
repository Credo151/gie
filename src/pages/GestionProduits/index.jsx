import React from "react";
import { Outlet } from "react-router-dom";
export default function GestionProduitsIndex() {
  // Ne pas afficher le sous-menu fixe ici : le popover dans la sidebar gère la sélection.
  // On se contente de rendre l'Outlet pour afficher les pages enfants.
  return (
    <div className="gestion-produits-page">
      <Outlet />
    </div>
  );
}
