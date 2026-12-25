import React from "react";
import "../../styles/ui-tokens.css";
import "../../styles/components.css";

/**
 * Composant Input Modulaire
 * 
 * @param {string} label - Libellé du champ
 * @param {string} name - Nom de l'input
 * @param {string} type - Type (text, email, password, etc.)
 * @param {string} value - Valeur du champ
 * @param {function} onChange - Gestionnaire de changement
 * @param {string} placeholder - Placeholder
 * @param {string} error - Message d'erreur éventuel
 * @param {boolean} disabled - Désactive le champ
 * @param {React.ReactNode} icon - Icône à afficher à gauche
 * @param {boolean} isTextArea - Si vrai, utilise une zone de texte
 */
const Input = ({
  label,
  name,
  id,
  type = "text",
  value,
  onChange,
  placeholder,
  error,
  disabled = false,
  icon,
  isTextArea = false,
  rows = 3,
  className = "",
  jsx: _jsx,
  ...props
}) => {
  const InputComponent = isTextArea ? "textarea" : "input";
  const hasError = !!error;

  // Use provided id or fallback to name, and ensure it's unique enough
  const inputId = id || name || `input-${Math.random().toString(36).substr(2, 9)}`;

  return (
    <div className={`ui-input-group ${hasError ? "ui-input--error" : ""} ${className}`}>
      {label && (
        <label htmlFor={inputId} className="ui-input-label">
          {label}
        </label>
      )}

      <div className={`ui-input-wrapper ${disabled ? "ui-input--disabled" : ""}`}>
        {icon && <span className="ui-input-icon">{icon}</span>}

        <InputComponent
          id={inputId}
          name={name}
          type={!isTextArea ? type : undefined}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          disabled={disabled}
          className="ui-input-field"
          rows={isTextArea ? rows : undefined}
          {...props}
        />
      </div>

      {hasError && <span className="ui-input-error-msg">{error}</span>}
    </div>
  );
};

export default Input;
