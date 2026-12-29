/** Calculs de couleurs (« #rrggbb ») pour l'apparence de la plateforme et des documents. */

const WHITE = "#ffffff";

export const isHexColor = (value) => /^#[0-9a-f]{6}$/i.test(String(value || ""));

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Mélange `hex` avec `other` ; `share` = part de `hex` (0 à 1). */
export function mix(hex, other, share) {
  const a = hexToRgb(hex);
  const b = hexToRgb(other);
  const channel = (i) => Math.round(a[i] * share + b[i] * (1 - share)).toString(16).padStart(2, "0");
  return `#${channel(0)}${channel(1)}${channel(2)}`;
}

export const lighten = (hex, share) => mix(hex, WHITE, share);
export const darken = (hex, share) => mix(hex, "#000000", share);

function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Assombrit `hex` jusqu'au contraste WCAG AA (4,5) avec le blanc, comme texte ou comme fond. */
export function readableOnWhite(hex) {
  let color = hex;
  while (1.05 / (luminance(color) + 0.05) < 4.5) color = darken(color, 0.94);
  return color;
}
