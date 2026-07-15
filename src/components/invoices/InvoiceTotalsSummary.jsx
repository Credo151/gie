import React, { useMemo } from "react";
import { computeInvoiceTotals, formatAmountFr } from "../../utils/invoiceAmounts";

export function InvoiceTotalsSummary({
  rows,
  codePromo,
  rabaisFcfa,
  onCodePromoChange,
  onRabaisChange,
  labels = {},
}) {
  const totals = useMemo(() => computeInvoiceTotals(rows, rabaisFcfa), [rows, rabaisFcfa]);

  const lb = {
    totalHT: labels.totalHT ?? "Total HT",
    montantTVA: labels.montantTVA ?? "Montant TVA",
    montantTTC: labels.montantTTC ?? "Montant TTC",
    codePromoLine: labels.codePromoLine ?? "Code Promo",
    codePromoPlaceholder: labels.codePromoPlaceholder ?? "Code promo",
    montantPlaceholder:
      labels.montantPlaceholder ?? labels.rabaisPlaceholder ?? "Montant (FCFA)",
  };

  return (
    <div className="nouvelle-facture-totals">
      <div className="nouvelle-facture-totals-grid">
        <span className="nouvelle-facture-totals-col-label">{lb.totalHT} :</span>
        <span className="nouvelle-facture-totals-col-value">{formatAmountFr(totals.totalHT)}</span>

        <span className="nouvelle-facture-totals-col-label">{lb.montantTVA} :</span>
        <span className="nouvelle-facture-totals-col-value">{formatAmountFr(totals.montantTVA)}</span>

        <span className="nouvelle-facture-totals-col-label">{lb.codePromoLine} :</span>
        <input
          type="text"
          className="nouvelle-facture-totals-input nouvelle-facture-totals-input--compact"
          placeholder={lb.codePromoPlaceholder}
          value={codePromo}
          onChange={(e) => onCodePromoChange(e.target.value)}
          aria-label={lb.codePromoPlaceholder}
        />

        <span className="nouvelle-facture-totals-col-label nouvelle-facture-totals-col-label--spacer" aria-hidden="true">
          &nbsp;
        </span>

        <input
          type="text"
          inputMode="decimal"
          className="nouvelle-facture-totals-input nouvelle-facture-totals-input--compact"
          placeholder={lb.montantPlaceholder}
          value={rabaisFcfa}
          onChange={(e) => onRabaisChange(e.target.value)}
          aria-label={lb.montantPlaceholder}
        />

        <div className="nouvelle-facture-totals-sep" role="presentation" />

        <span className="nouvelle-facture-totals-col-label">{lb.montantTTC} :</span>
        <span className="nouvelle-facture-totals-col-value nouvelle-facture-totals-col-value--emphasis">
          {formatAmountFr(totals.montantTTC)}
        </span>
      </div>
    </div>
  );
}
