import React from "react";
import "../../styles/ui-tokens.css";
import "../../styles/components.css";

/**
 * Composant Breadcrumb (Fil d'Ariane)
 * 
 * @param {Array} items - Liste d'objets { label, href, icon, active }
 * @param {React.ReactNode} separator - Séparateur personnalisé
 */
const Breadcrumb = ({
  items = [],
  separator = "/",
  className = ""
}) => {
  return (
    <nav className={`ui-breadcrumb ${className}`} aria-label="Breadcrumb">
      <ol className="ui-breadcrumb-list">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          const isActive = item.active || isLast;

          return (
            <React.Fragment key={index}>
              <li
                className={`ui-breadcrumb-item ${isActive ? "active" : ""}`}
              >
                {item.href && !isLast ? (
                  <a
                    href={item.href}
                    className="ui-breadcrumb-link"
                  >
                    {item.icon && <span className="ui-breadcrumb-icon">{item.icon}</span>}
                    {item.label}
                  </a>
                ) : (
                  <span className="ui-breadcrumb-text">
                    {item.icon && <span className="ui-breadcrumb-icon">{item.icon}</span>}
                    {item.label}
                  </span>
                )}
              </li>
              {!isLast && (
                <li className="ui-breadcrumb-separator" aria-hidden="true">
                  {separator}
                </li>
              )}
            </React.Fragment>
          );
        })}
      </ol>
    </nav>
  );
};

export default Breadcrumb;
