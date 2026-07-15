import React from "react";

/**
 * Aperçu image ou initiale — `variant` sm (tableau) ou xl (fiche / édition).
 */
export default function ImagePreviewStub({ name, src, variant = "sm", className = "" }) {
  const xl = variant === "xl";
  if (src) {
    return (
      <img
        className={`product-image-preview${xl ? " product-image-preview--xl" : ""} ${className}`.trim()}
        src={src}
        alt={name || ""}
      />
    );
  }
  const letter = (name || "?").trim().slice(0, 1).toUpperCase();
  return (
    <div
      className={`product-image-stub${xl ? " product-image-stub--xl" : ""} ${className}`.trim()}
      aria-hidden
    >
      <span>{letter}</span>
    </div>
  );
}
