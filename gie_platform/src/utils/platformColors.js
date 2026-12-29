import { darken, isHexColor, lighten, mix, readableOnWhite } from "./color";

const DARK = "#0f172a";

/**
 * Déclinaison d'une couleur en variables de thème (mêmes noms que styles/ui-tokens.css) :
 * boutons et accents à la couleur choisie, barre latérale dans sa version sombre.
 * Sans couleur choisie : aucune variable, le thème d'origine s'applique.
 */
export function platformColorVars(color) {
  if (!isHexColor(color)) return {};
  const accent = readableOnWhite(color);
  const hover = darken(accent, 0.84);
  const mid = mix(accent, DARK, 0.62);
  const deep = mix(accent, DARK, 0.45);
  const tint = lighten(accent, 0.06);
  const soft = lighten(accent, 0.17);

  return {
    "--brand-primary": accent,
    "--brand-secondary": deep,
    "--brand-secondary-mid": mid,
    "--brand-select": soft,
    "--brand-bg": lighten(accent, 0.04),
    "--brand-wave-1": deep,
    "--brand-wave-2": mid,
    "--brand-wave-3": accent,
    "--brand-hover": hover,
    "--brand-active-fg": mid,
    "--brand-chart": accent,

    "--primary-50": tint,
    "--primary-100": soft,
    "--primary-200": lighten(accent, 0.32),
    "--primary-300": lighten(accent, 0.55),
    "--primary-400": lighten(accent, 0.8),
    "--primary-500": accent,
    "--primary-600": hover,
    "--primary-700": mid,
    "--primary-800": mix(accent, DARK, 0.53),
    "--primary-900": deep,
    "--primary-950": mix(accent, DARK, 0.25),

    "--Couleurs-Primaire-50": tint,
    "--Couleurs-Primaire-100": soft,
    "--Couleurs-Primaire-400": lighten(accent, 0.8),
    "--Couleurs-Primaire-500": accent,
    "--Couleurs-Primaire-900": accent,
    "--Couleurs-Primaire-950": deep,

    "--Couleurs-bouton-defaut": accent,
    "--Couleurs-bouton-hover": hover,
    "--Couleurs-sidebar-active": soft,
    "--Couleurs-menu-actif-employe": soft,
    "--Couleurs-logo-bg": accent,
    "--Couleurs-sidebar-bg": deep,
    "--Couleurs-fond-plateforme": lighten(accent, 0.04),

    "--accent-500": accent,
    "--info": accent,
  };
}
