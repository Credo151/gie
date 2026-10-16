/** Parse un montant saisi (espaces, virgule décimale FR). */
export function parseAmountFr(s) {
  if (s == null || s === "") return 0;
  const t = String(s).replace(/\s/g, "").replace(/,/g, ".");
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : 0;
}

/** Affichage entier avec espaces (ex. 100 000). */
export function formatAmountFr(n) {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Math.round(n));
}

/**
 * Montant HT d'une ligne : quantité × prix unitaire.
 * Compat : `prixUnitaire` ou ancien champ `prix`.
 */
export function computeLineMontantHT(row) {
  const q = parseAmountFr(row.quantite);
  const pu = parseAmountFr(row.prixUnitaire ?? row.prix);
  return q * pu;
}

/**
 * Montant TVA pour une ligne : HT × (TVA % / 100).
 */
export function computeLineTVAMontant(row) {
  const ht = computeLineMontantHT(row);
  const tvaPct = parseAmountFr(row.tva ?? row.taxe);
  return ht * (tvaPct / 100);
}

/**
 * Chaîne affichée dans la cellule « Montant HT » (vide si aucune base utile).
 */
export function formatLineMontantHTDisplay(row) {
  const qStr = String(row.quantite ?? "").trim();
  const puStr = String(row.prixUnitaire ?? row.prix ?? "").trim();
  if (!qStr && !puStr) return "";
  const montant = computeLineMontantHT(row);
  return Number.isInteger(montant) ? formatAmountFr(montant) : formatDecimalFr(montant);
}

/**
 * Totaux facture : somme des HT, somme des TVA, TTC après rabais global (devise de l'entreprise).
 */
export function computeInvoiceTotals(rows, rabaisGlobalStr) {
  const list = Array.isArray(rows) ? rows : [];
  let totalHT = 0;
  let montantTVA = 0;
  for (const r of list) {
    totalHT += computeLineMontantHT(r);
    montantTVA += computeLineTVAMontant(r);
  }
  const rabais = parseAmountFr(rabaisGlobalStr);
  const montantTTC = Math.max(0, totalHT + montantTVA - rabais);
  return { totalHT, montantTVA, montantTTC, rabais };
}

/** Décimaux type relevé (ex. 27 000,00). */
export function formatDecimalFr(n, fractionDigits = 2) {
  return new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(n);
}
