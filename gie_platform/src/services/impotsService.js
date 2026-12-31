import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { operationalScopeHeaders } from "./subsidiaryContext";

const EMPTY_SUMMARY = (annee) => ({ annee, devises: [] });

/**
 * Charges patronales et retenues salariales de l'année, issues des bulletins.
 * @returns {Promise<{ annee: number, devises: Array<{ devise: string, bulletins: number, bulletinsSansDetail: number, mois: Array<{ mois: number, brut: number, patronal: number, salarial: number }>, totaux: { brut: number, patronal: number, salarial: number }, rubriques: Array<{ id: string, nom: string, nature: string, patronal: number[], salarial: number[], totalPatronal: number, totalSalarial: number }> }> }>}
 */
export async function getPayrollTaxSummary(annee) {
  if (USE_MOCK_JSON) return EMPTY_SUMMARY(annee);
  const res = await fetch(
    `${API_BASE_URL}/impots/paie?annee=${encodeURIComponent(annee)}`,
    { headers: operationalScopeHeaders() },
  );
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.message || "Impossible de charger les données fiscales de la paie");
  }
  return data || EMPTY_SUMMARY(annee);
}

/** Montant dans la devise de l'entreprise, sans conversion. */
export function formatMontantDevise(value, devise) {
  const n = Number(value) || 0;
  const code = String(devise || "").toUpperCase();
  const label = code === "XOF" || code === "XAF" ? "FCFA" : code;
  return `${n.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}${label ? ` ${label}` : ""}`;
}

export const NATURE_LABELS = {
  cotisation: "Cotisation sociale",
  impot: "Impôt",
  retenue: "Autre retenue",
};
