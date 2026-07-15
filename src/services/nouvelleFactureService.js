import { USE_MOCK_JSON } from "./dataConfig";

/**
 * Charge la config de la page Nouvelle facture (labels, colonnes, etc.).
 * @returns {Promise<Object>}
 */
export async function getNouvelleFactureConfig() {
  if (USE_MOCK_JSON) {
    const res = await fetch("/data/nouvelleFactureConfig.json");
    if (!res.ok) throw new Error("Impossible de charger la config");
    return res.json();
  }
  // En prod, on peut charger depuis l'API ou garder une config locale
  const res = await fetch("/data/nouvelleFactureConfig.json");
  return res.json();
}
