import React from "react";
import PlusIcon from "../icons/PlusIcon";

/**
 * AddButton — Bouton "Ajouter" configurable
 *
 * @param {string}   label   - Le nom de l'objet à ajouter (ex: "facture", "produit", "projet")
 * @param {Function} onClick - Action au clic
 * @param {string}   className - Classe CSS supplémentaire
 */
export default function AddButton({ label = "élément", onClick, className = "" }) {
    return (
        <button
            type="button"
            className={`btn-primary ${className}`}
            onClick={onClick}
            style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}
        >
            <PlusIcon className="plus-icon add-button-plus" />
            <span>Ajouter {label}</span>
        </button>
    );
}
