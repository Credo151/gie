import React from "react";
import { Outlet } from "react-router-dom";

// Layout racine pour les pages GestionFactures.
// La sidebar gère le choix du sous-menu via le popover.
export default function GestionFacturesIndex() {
    return (
        <div className="gestion-factures-page">
            <Outlet />
        </div>
    );
}
