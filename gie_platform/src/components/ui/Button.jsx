import React from "react";
import "../../styles/ui-tokens.css";
import "../../styles/components.css";

/**
 * Composant Bouton Modulaire
 * 
 * @param {string} variant - 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
 * @param {string} size - 'sm' | 'md' | 'lg'
 * @param {boolean} isLoading - Affiche un indicateur de chargement
 * @param {boolean} disabled - Désactive le bouton
 * @param {React.ReactNode} leftIcon - Icône à gauche du texte
 * @param {React.ReactNode} rightIcon - Icône à droite du texte
 * @param {string} className - Classes CSS additionnelles
 * @param {string} type - 'button' | 'submit' | 'reset'
 */
const Button = ({
  children,
  onClick,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  disabled = false,
  leftIcon,
  rightIcon,
  className = "",
  type = "button",
  jsx: _jsx,
  ...props
}) => {
  const baseClass = "btn-ui";
  const variantClass = `btn-ui--${variant}`;
  const sizeClass = `btn-ui--${size}`;
  const loadingClass = isLoading ? "btn-ui--loading" : "";

  return (
    <button
      type={type}
      className={`${baseClass} ${variantClass} ${sizeClass} ${loadingClass} ${className}`}
      onClick={onClick}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading && <span className="btn-ui-spinner"></span>}
      {!isLoading && leftIcon && <span className="btn-ui-icon-left">{leftIcon}</span>}
      <span className="btn-ui-content">{children}</span>
      {!isLoading && rightIcon && <span className="btn-ui-icon-right">{rightIcon}</span>}
    </button>
  );
};

export default Button;
