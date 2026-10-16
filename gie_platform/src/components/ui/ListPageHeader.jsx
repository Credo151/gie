import React from "react";

/**
 * En-tête de page liste : titre et zone actions (sans fil d'Ariane).
 * @param {React.ReactNode} [titleTrailing] — élément à droite du titre (ex. icône filtre)
 */
export default function ListPageHeader({
  title,
  titleLeading = null,
  titleTrailing = null,
  actions,
  className = "",
}) {
  const hasTitleExtras = Boolean(titleLeading || titleTrailing);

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
        <h3 style={{ margin: 0, color: "#23140f" }}>
          {hasTitleExtras ? (
            <span className="list-page-header__title-row">
              {titleLeading}
              <span className="list-page-header__title-text">{title}</span>
              {titleTrailing}
            </span>
          ) : (
            title
          )}
        </h3>
      </div>
      {actions != null && (
        <div style={{ display: "flex", gap: 12 }}>{actions}</div>
      )}
    </div>
  );
}
