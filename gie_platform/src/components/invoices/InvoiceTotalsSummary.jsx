import React, { useMemo } from "react";
import { computeInvoiceTotals, formatAmountFr } from "../../utils/invoiceAmounts";
import { convertCurrency, formatCurrency, formatRate } from "../../utils/currency";

function formatRateDate(iso) {
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("fr-FR")
    : "";
}

export function InvoiceTotalsSummary({
  rows,
  codePromo,
  rabaisFcfa,
  onCodePromoChange,
  onRabaisChange,
  labels = {},
  currency = null,
  targetCurrency = null,
  exchange = null,
}) {
  const totals = useMemo(() => computeInvoiceTotals(rows, rabaisFcfa), [rows, rabaisFcfa]);
  const conversion = useMemo(
    () => convertCurrency(totals.montantTTC, currency, targetCurrency, exchange),
    [currency, totals.montantTTC, exchange, targetCurrency],
  );
  const fmt = (n) => (currency ? formatCurrency(n, currency) : formatAmountFr(n));
  const rateDate = formatRateDate(conversion?.updatedAt);

  const lb = {
    totalHT: labels.totalHT ?? "Total HT",
    montantTVA: labels.montantTVA ?? "Montant TVA",
    montantTTC: labels.montantTTC ?? "Montant TTC",
    codePromoLine: labels.codePromoLine ?? "Code Promo",
    codePromoPlaceholder: labels.codePromoPlaceholder ?? "Code promo",
    montantPlaceholder:
      labels.montantPlaceholder ?? labels.rabaisPlaceholder ?? "Rabais",
  };

  return (
    <div className="nouvelle-facture-totals">
      <div className="nouvelle-facture-totals-grid">
        <span className="nouvelle-facture-totals-col-label">{lb.totalHT} :</span>
        <span className="nouvelle-facture-totals-col-value">{fmt(totals.totalHT)}</span>

        <span className="nouvelle-facture-totals-col-label">{lb.montantTVA} :</span>
        <span className="nouvelle-facture-totals-col-value">{fmt(totals.montantTVA)}</span>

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
          {fmt(totals.montantTTC)}
        </span>

        {conversion ? (
          <>
            <span className="nouvelle-facture-totals-col-label">
              {lb.montantTTC} ({conversion.to}) :
            </span>
            <span className="nouvelle-facture-totals-col-value">
              {formatCurrency(conversion.amount, conversion.to)}
            </span>
            <span className="nouvelle-facture-totals-rate">
              {formatRate(conversion.rate, conversion.from, conversion.to)}
              {rateDate ? ` · taux du ${rateDate}` : ""}
            </span>
          </>
        ) : null}
      </div>
    </div>
  );
}
