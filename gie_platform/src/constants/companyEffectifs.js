/** Tranches d'effectif proposées à l'inscription (valeur stockée → libellé affiché). */
export const EFFECTIF_LABELS = {
  "1-10": "1 à 10",
  "11-50": "11 à 50",
  "51-200": "51 à 200",
  "200+": "Plus de 200",
};

export function formatEffectif(value) {
  const key = String(value || "").trim();
  return EFFECTIF_LABELS[key] || key;
}
