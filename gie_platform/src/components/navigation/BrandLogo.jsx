import React from "react";

/**
 * Marque GIE — cercle jaune pâle + G orange, texte « Gestion intégrée des entreprises ».
 */
export default function BrandLogo({
  className = "",
  titleClassName = "",
  compact = false,
}) {
  return (
    <div className={`brand-logo ${className}`.trim()}>
      <span className="brand-logo__mark logo-circle" aria-hidden="true">
        G
      </span>
      {!compact ? (
        <div className={`brand-logo__text ${titleClassName}`.trim()}>
          <span className="brand-logo__line">Gestion intégrée</span>
          <span className="brand-logo__line">des entreprises</span>
        </div>
      ) : null}
    </div>
  );
}
