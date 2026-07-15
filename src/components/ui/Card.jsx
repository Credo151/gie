import React from "react";
import "../../styles/ui-tokens.css";
import "../../styles/components.css";

/**
 * Composant Card
 */
const Card = ({
  children,
  title,
  subtitle,
  footer,
  className = "",
  jsx,
  ...props
}) => {
  return (
    <div className={`ui-card ${className}`}>
      {(title || subtitle) && (
        <div className="ui-card-header">
          {title && <h3 className="ui-card-title">{title}</h3>}
          {subtitle && <p className="ui-card-subtitle">{subtitle}</p>}
        </div>
      )}

      <div className="ui-card-body">
        {children}
      </div>

      {footer && (
        <div className="ui-card-footer">
          {footer}
        </div>
      )}
    </div>
  );
};

export default Card;
