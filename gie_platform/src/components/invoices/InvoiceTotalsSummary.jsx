import React, { useEffect, useMemo, useState } from "react";
import { computeInvoiceTotals, formatAmountFr } from "../../utils/invoiceAmounts";
import { convertCurrency, formatCurrency, formatRate } from "../../utils/currency";
import { verifierCodePromo } from "../../services/codePromoService";

function formatRateDate(iso) {
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("fr-FR")
    : "";
}

function computeLocalPromoAmount(promo, brut) {
  if (!promo) return 0;
  const rawVal = String(promo.valeur || "")
    .replace(/\s+/g, "")
    .replace(/,/g, ".")
    .replace(/[^\d.-]/g, "");
  const valNum = parseFloat(rawVal) || 0;
  const isPct =
    String(promo.type || "").trim() === "%" || String(promo.valeur || "").includes("%");
  if (isPct) {
    return Math.round(brut * (Math.min(100, Math.max(0, valNum)) / 100) * 100) / 100;
  }
  return Math.min(brut, Math.max(0, Math.round(valNum * 100) / 100));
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
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [promoError, setPromoError] = useState("");
  const [checkingPromo, setCheckingPromo] = useState(false);

  const totals = useMemo(() => computeInvoiceTotals(rows, rabaisFcfa), [rows, rabaisFcfa]);
  const baseBrut = useMemo(
    () => Math.max(0, Math.round((totals.totalHT + totals.montantTVA) * 100) / 100),
    [totals.totalHT, totals.montantTVA],
  );
  const conversion = useMemo(
    () => convertCurrency(totals.montantTTC, currency, targetCurrency, exchange),
    [currency, totals.montantTTC, exchange, targetCurrency],
  );
  const fmt = (n) => (currency ? formatCurrency(n, currency) : formatAmountFr(n));
  const rateDate = formatRateDate(conversion?.updatedAt);

  useEffect(() => {
    if (!appliedPromo) return;
    if (String(codePromo || "").trim().toUpperCase() !== appliedPromo.code) {
      setAppliedPromo(null);
      return;
    }
    const nextRabais = computeLocalPromoAmount(appliedPromo, baseBrut);
    const nextStr = String(nextRabais);
    if (String(rabaisFcfa || "").trim() !== nextStr) {
      onRabaisChange(nextStr);
    }
  }, [appliedPromo, baseBrut, codePromo, onRabaisChange, rabaisFcfa]);

  const handleApplyPromo = async () => {
    const trimmed = String(codePromo || "").trim();
    if (!trimmed) {
      setPromoError("Saisissez un code promo.");
      return;
    }
    setCheckingPromo(true);
    setPromoError("");
    try {
      const res = await verifierCodePromo(trimmed, baseBrut);
      setAppliedPromo(res.promo);
      onCodePromoChange(res.code);
      onRabaisChange(String(res.rabaisMontant));
    } catch (err) {
      setAppliedPromo(null);
      setPromoError(err?.message || "Code promo invalide.");
    } finally {
      setCheckingPromo(false);
    }
  };

  const handleClearPromo = () => {
    setAppliedPromo(null);
    setPromoError("");
    onCodePromoChange("");
    onRabaisChange("");
  };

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
        <div className="nouvelle-facture-totals-promo-row">
          <input
            type="text"
            className="nouvelle-facture-totals-input nouvelle-facture-totals-input--compact"
            placeholder={lb.codePromoPlaceholder}
            value={codePromo}
            onChange={(e) => {
              setPromoError("");
              onCodePromoChange(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleApplyPromo();
              }
            }}
            aria-label={lb.codePromoPlaceholder}
          />
          {appliedPromo ? (
            <button
              type="button"
              className="nouvelle-facture-totals-promo-btn nouvelle-facture-totals-promo-btn--clear"
              onClick={handleClearPromo}
            >
              Retirer
            </button>
          ) : (
            <button
              type="button"
              className="nouvelle-facture-totals-promo-btn"
              disabled={checkingPromo || !String(codePromo || "").trim()}
              onClick={handleApplyPromo}
            >
              {checkingPromo ? "…" : "Appliquer"}
            </button>
          )}
        </div>

        {promoError ? (
          <span className="nouvelle-facture-totals-promo-msg nouvelle-facture-totals-promo-msg--error">
            {promoError}
          </span>
        ) : appliedPromo ? (
          <span className="nouvelle-facture-totals-promo-msg nouvelle-facture-totals-promo-msg--ok">
            Code {appliedPromo.code} appliqué ({appliedPromo.valeur}
            {appliedPromo.type === "%" && !String(appliedPromo.valeur).includes("%") ? " %" : ""})
          </span>
        ) : null}

        <span className="nouvelle-facture-totals-col-label nouvelle-facture-totals-col-label--spacer" aria-hidden="true">
          &nbsp;
        </span>

        <input
          type="text"
          inputMode="decimal"
          className="nouvelle-facture-totals-input nouvelle-facture-totals-input--compact"
          placeholder={lb.montantPlaceholder}
          value={rabaisFcfa}
          readOnly={Boolean(appliedPromo)}
          title={appliedPromo ? "Rabais calculé automatiquement depuis le code promo" : undefined}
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
