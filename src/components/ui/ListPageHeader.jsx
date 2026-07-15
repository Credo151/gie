import React from "react";

/**
 * En-tête de page liste : fil d’Ariane, titre, zone actions (Exporter, Importer, etc.).
 * @param {string} [className] — classes additionnelles sur le conteneur (ex. alignement haut)
 */
export default function ListPageHeader({ breadcrumb, title, actions, className = "" }) {
  return (
    <div
      className={className}
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 16,
        marginBottom: 18,
      }}
    >
      <div>
        {breadcrumb != null && (
          <div style={{ color: "#6b4425", fontSize: 13, marginBottom: 6 }}>{breadcrumb}</div>
        )}
        <h3 style={{ margin: 0, color: "#23140f" }}>{title}</h3>
      </div>
      {actions != null && <div style={{ display: "flex", gap: 12 }}>{actions}</div>}
    </div>
  );
}
