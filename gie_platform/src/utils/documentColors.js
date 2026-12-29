import { hexToRgb, isHexColor, lighten, readableOnWhite } from "./color";

/** Bleu du bulletin France : couleur par défaut de tous les bulletins. */
export const DEFAULT_DOCUMENT_COLOR = "#1e3a8a";

const DEFAULTS = {
  "--doc-primary": DEFAULT_DOCUMENT_COLOR,
  "--doc-soft": "#dbeafe",
  "--doc-tint": "#eff6ff",
  "--doc-band": "#2b2b2b",
};

/**
 * Variables CSS des documents (bulletins, factures).
 * Sans couleur choisie : bulletins bleus et bandeau de facture noir, comme à l'origine.
 * Une couleur trop claire est assombrie : elle porte du texte blanc et des titres sur fond blanc.
 */
export function documentColorVars(color) {
  if (!isHexColor(color) || color.toLowerCase() === DEFAULT_DOCUMENT_COLOR) return {};
  const primary = readableOnWhite(color);
  return {
    "--doc-primary": primary,
    "--doc-soft": lighten(primary, 0.16),
    "--doc-tint": lighten(primary, 0.07),
    "--doc-band": primary,
  };
}

/** Toutes les variables, pour un aperçu indépendant des couleurs déjà appliquées à la page. */
export const documentPreviewVars = (color) => ({ ...DEFAULTS, ...documentColorVars(color) });

function readVar(name) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return isHexColor(value) ? value : null;
}

/** Couleurs courantes des documents pour jsPDF. */
export function documentColorsRgb() {
  const rgb = (name) => hexToRgb(readVar(name) || DEFAULTS[name]);
  return {
    primary: rgb("--doc-primary"),
    soft: rgb("--doc-soft"),
  };
}

/** Bandeau des factures (noir sauf couleur choisie). */
export const documentBandRgb = () => hexToRgb(readVar("--doc-band") || DEFAULTS["--doc-band"]);
