import React, { useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { KPolygoneLogo } from "../../../components/invoices/KPolygoneLogo";
import { InvoicePreviewActionsMenu } from "../../../components/invoices/InvoicePreviewActionsMenu";
import {
  parseAmountFr,
  formatAmountFr,
  computeInvoiceTotals,
  formatLineMontantHTDisplay,
} from "../../../utils/invoiceAmounts";
import "../../../styles/invoice-preview.css";

const PLACEHOLDER_DESC =
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore.";

function formatInvoiceDate(d) {
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

function buildInvoiceNumbers() {
  const n = Date.now() % 10000;
  return {
    srn: `SRN ${1000 + (n % 9000)}`,
    reference: `ref${239800 + (n % 500)}`,
  };
}

function montantHTDisplay(row) {
  const s = row.montantHT != null && String(row.montantHT).trim() !== "" ? String(row.montantHT) : "";
  if (s) return `${formatAmountFr(parseAmountFr(s))} FCFA`;
  const computed = formatLineMontantHTDisplay(row);
  return computed ? `${computed} FCFA` : "—";
}

function puDisplay(row) {
  const raw = row.prixUnitaire ?? row.prix;
  if (raw == null || String(raw).trim() === "") return "—";
  return `${formatAmountFr(parseAmountFr(raw))} FCFA`;
}

export default function InvoicePreview() {
  const navigate = useNavigate();
  const { state } = useLocation();

  const draft = state || {};
  const {
    selectedClient = null,
    clientName = "",
    entrepotLabel = "",
    rows = [],
    description = "",
    codePromo = "",
    rabaisFcfa = "",
  } = draft;

  const { srn, reference } = useMemo(() => buildInvoiceNumbers(), []);

  const issueDate = useMemo(() => new Date(), []);
  const dueDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 60);
    return d;
  }, []);

  const totals = useMemo(() => computeInvoiceTotals(rows, rabaisFcfa), [rows, rabaisFcfa]);

  const displayRows = useMemo(() => {
    const list = Array.isArray(rows) && rows.length > 0 ? rows : [];
    if (list.length > 0) return list;
    return [
      {
        id: "empty",
        nom: "—",
        quantite: "",
        prixUnitaire: "",
        tva: "",
        montantHT: "",
      },
    ];
  }, [rows]);

  const clientDisplay = selectedClient || {
    nom: clientName || "—",
    adresse: "—",
    telephone: "—",
    email: "—",
  };

  const handleMenuAction = (id) => {
    switch (id) {
      case "edit":
        navigate(-1);
        break;
      case "delete":
        if (window.confirm("Supprimer cette facture ?")) {
          navigate("/gestion-factures/factures/gerer");
        }
        break;
      case "print":
        window.print();
        break;
      default:
        console.log("[facture action]", id);
    }
  };

  return (
    <div className="invoice-preview-page">
      <header className="invoice-preview-header">
        <div className="invoice-preview-header-left">
          <button
            type="button"
            className="invoice-preview-back"
            onClick={() => navigate(-1)}
            aria-label="Retour"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden
            >
              <path
                d="M11.4375 18.75L4.6875 12L11.4375 5.25"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M5.625 12H19.3125"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <h1 className="invoice-preview-header-title">Détails</h1>
        </div>
        <InvoicePreviewActionsMenu onAction={handleMenuAction} />
      </header>

      <article className="invoice-preview-card">
        <section className="invoice-preview-top-strip" aria-label="En-tête facture">
          <div className="invoice-preview-logo-wrap">
            <KPolygoneLogo />
          </div>
          <div className="invoice-preview-top-spacer" aria-hidden />
          <div className="invoice-preview-top-right">
            <div className="invoice-preview-facture-headings">
              <h2 className="invoice-preview-facture-title">FACTURE</h2>
              <p className="invoice-preview-srn">{srn}</p>
              <p className="invoice-preview-reference">Référence: {reference}</p>
            </div>
            <div className="invoice-preview-gross-box">
              <span className="invoice-preview-gross-label">Montant TTC</span>
              <p className="invoice-preview-gross-value">
                {formatAmountFr(totals.montantTTC)} FCFA
              </p>
            </div>
          </div>
        </section>

        <section className="invoice-preview-billing-strip" aria-label="Client et échéances">
          <div className="invoice-preview-bill-to">
            <h3>Facturer à</h3>
            <p className="invoice-preview-client-name">{clientDisplay.nom || "—"}</p>
            <p className="invoice-preview-client-line">{clientDisplay.adresse || "—"}</p>
            <p className="invoice-preview-meta-label">
              Téléphone : <span className="invoice-preview-meta-value">{clientDisplay.telephone || "—"}</span>
            </p>
            <p className="invoice-preview-meta-label">
              Email : <span className="invoice-preview-meta-value">{clientDisplay.email || "—"}</span>
            </p>
            {entrepotLabel ? (
              <p className="invoice-preview-meta-label">
                Entrepôt : <span className="invoice-preview-meta-value">{entrepotLabel}</span>
              </p>
            ) : null}
          </div>
          <div className="invoice-preview-dates-column">
            <div className="invoice-preview-date-block">
              <span className="invoice-preview-date-label">Date de facturation</span>
              <span className="invoice-preview-date-value">{formatInvoiceDate(issueDate)}</span>
            </div>
            <div className="invoice-preview-date-block">
              <span className="invoice-preview-date-label">Date d&apos;échéance</span>
              <span className="invoice-preview-date-value">{formatInvoiceDate(dueDate)}</span>
            </div>
            <div className="invoice-preview-date-block">
              <span className="invoice-preview-date-label">Conditions</span>
              <span className="invoice-preview-date-value">Paiement à réception</span>
            </div>
          </div>
        </section>

        <div className="invoice-preview-table-wrap">
          <table className="invoice-preview-table">
            <thead>
              <tr>
                <th>Nom de l&apos;article</th>
                <th>Prix unitaire (PU)</th>
                <th>Quantité</th>
                <th>TVA %</th>
                <th>Montant HT</th>
              </tr>
            </thead>
            <tbody>
              {displayRows.map((row) => (
                <tr key={row.id}>
                  <td className="invoice-preview-col-nom">{row.nom || "—"}</td>
                  <td>{puDisplay(row)}</td>
                  <td>{row.quantite || "—"}</td>
                  <td>{row.tva != null && String(row.tva).trim() !== "" ? `${row.tva} %` : row.taxe != null && String(row.taxe).trim() !== "" ? `${row.taxe} %` : "—"}</td>
                  <td className="invoice-preview-col-montant">{montantHTDisplay(row)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <footer className="invoice-preview-footer">
          <div className="invoice-preview-footer-left">
            <div className="invoice-preview-footer-block">
              <p className="invoice-preview-sub">Date</p>
              <p className="invoice-preview-note-date">{formatInvoiceDate(issueDate)}</p>
            </div>
            <div className="invoice-preview-footer-block">
              <p className="invoice-preview-sub">Devise de paiement</p>
              <p className="invoice-preview-sub-val">Franc FCFA</p>
            </div>
            <div className="invoice-preview-footer-block invoice-preview-footer-block--desc">
              <p className="invoice-preview-sub">Description</p>
              <p className="invoice-preview-note-body">
                {description?.trim() || PLACEHOLDER_DESC}
              </p>
            </div>
          </div>
          <div className="invoice-preview-footer-right">
            <div className="invoice-preview-total-row">
              <span>Total HT</span>
              <span>{formatAmountFr(totals.totalHT)} FCFA</span>
            </div>
            <div className="invoice-preview-total-row">
              <span>Montant TVA</span>
              <span>{formatAmountFr(totals.montantTVA)} FCFA</span>
            </div>
            <div className="invoice-preview-total-row">
              <span>Code promo</span>
              <span>{codePromo?.trim() ? codePromo.trim() : "—"}</span>
            </div>
            <div className="invoice-preview-total-row">
              <span>Rabais</span>
              <span>{formatAmountFr(totals.rabais)} FCFA</span>
            </div>
            <hr className="invoice-preview-total-divider" />
            <div className="invoice-preview-total-final">
              <span>Montant TTC</span>
              <span>{formatAmountFr(totals.montantTTC)} FCFA</span>
            </div>
          </div>
        </footer>
      </article>
    </div>
  );
}
