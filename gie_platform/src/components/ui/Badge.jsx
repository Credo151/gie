import React from "react";
import "../../styles/ui-tokens.css";
import "../../styles/components.css";

/**
 * Composant Badge (étiquette de statut)
 * 
 * @param {string} variant - 'default' | 'success' | 'warning' | 'error' | 'info' | 'outline'
 * @param {string} size - 'sm' | 'md'
 */
const Badge = ({
  children,
  variant = "default",
  size = "md",
  className = "",
  jsx,
  ...props
}) => {
  return (
    <span className={`ui-badge ui-badge--${variant} ui-badge--${size} ${className}`}>
      {children}
    </span>
  );
};

export default Badge;
