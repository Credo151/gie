import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { InvoicePreviewActionsMenu } from "../../../components/invoices/InvoicePreviewActionsMenu";
import { InvoiceDocument } from "../../../components/invoices/InvoiceDocument";
import { deleteFacture } from "../../../services/factureService";
import { getEntrepriseProfile } from "../../../services/entrepriseService";
import { getFiscalConfig } from "../../../services/fiscalConfigService";
import {
  EXCHANGE_RATES_REFRESH_MS,
  getExchangeRates,
} from "../../../services/exchangeRateService";
import { buildInvoicePublicUrl } from "../../../utils/invoicePayment";
import { buildInvoiceDocument } from "../../../utils/invoiceDocument";
import { downloadInvoicePdf } from "../../../utils/invoicePdf";
import "../../../styles/invoice-preview.css";

export default function InvoicePreview() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const draft = state || {};
  const {
    selectedClient = null,
    clientName = "",
    rows = [],
    description = "",
    codePromo = "",
    rabaisFcfa = "",
    factureId = null,
    paiement = null,
  } = draft;

  const [entreprise, setEntreprise] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const fiscal = useMemo(() => {
    const config = getFiscalConfig();
    return {
      ...config,
      mentions: {
        ...config.mentions,
        facture: draft.mentionsFacture ?? config.mentions?.facture ?? "",
      },
    };
  }, [draft.mentionsFacture]);

  useEffect(() => {
    let cancelled = false;
    getEntrepriseProfile()
      .then((profile) => {
        if (!cancelled) setEntreprise(profile);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const [exchange, setExchange] = useState(null);
  useEffect(() => {
    let cancelled = false;
    const load = (force) =>
      getExchangeRates({ force }).then((rates) => {
        if (!cancelled) setExchange(rates);
      });
    load(false);
    const timer = window.setInterval(() => load(true), EXCHANGE_RATES_REFRESH_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  /** Même lien de paiement pour le QR à l'écran et dans le PDF téléchargé. */
  const stablePaiement = useMemo(() => {
    if (paiement?.lienPublic) return paiement;
    return { ...(paiement || {}), ...buildInvoicePublicUrl(paiement?.payToken) };
  }, [paiement]);

  const invoice = useMemo(
    () => ({
      numero: draft.factureNumero || draft.resumeForm?.factureNumero || "",
      reference: draft.reference || "",
      date: draft.date || draft.resumeForm?.dateFacture || "",
      dateEcheance: draft.dateEcheance || draft.resumeForm?.dateEcheance || "",
      statut: draft.statut || draft.resumeForm?.statut || "",
      clientName,
      lignes: rows,
      description,
      codePromo,
      rabaisFcfa,
      paiement: stablePaiement,
    }),
    [
      draft.factureNumero,
      draft.resumeForm,
      draft.reference,
      draft.date,
      draft.dateEcheance,
      draft.statut,
      clientName,
      rows,
      description,
      codePromo,
      rabaisFcfa,
      stablePaiement,
    ],
  );

  const doc = useMemo(
    () =>
      buildInvoiceDocument({
        invoice,
        client: selectedClient,
        entreprise,
        fiscal,
        exchange,
      }),
    [invoice, selectedClient, entreprise, fiscal, exchange],
  );

  const goBackToForm = () => {
    if (draft.fromCreate && draft.resumeForm) {
      navigate("/admin/gestion-factures/factures/nouvelle", {
        state: { editInvoice: draft.resumeForm },
      });
      return;
    }
    navigate(-1);
  };

  const exportPdf = async (mode) => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadInvoicePdf(null, selectedClient, {
        invoice,
        entreprise,
        fiscal,
        exchange,
        mode,
      });
    } catch (e) {
      console.error(e);
      window.alert("Impossible de générer le PDF de la facture.");
    } finally {
      setDownloading(false);
    }
  };

  const handleMenuAction = async (id) => {
    switch (id) {
      case "edit":
        goBackToForm();
        break;
      case "download":
        await exportPdf("download");
        break;
      case "delete":
        if (!window.confirm("Supprimer cette facture ?")) break;
        try {
          if (factureId != null) {
            await deleteFacture(factureId);
          }
          navigate("/admin/gestion-factures/factures/gerer");
        } catch (e) {
          console.error(e);
          window.alert(e?.message || "Suppression impossible.");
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
            onClick={goBackToForm}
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
          <h1 className="invoice-preview-header-title">Aperçu facture</h1>
        </div>
        <InvoicePreviewActionsMenu onAction={handleMenuAction} />
      </header>

      <InvoiceDocument doc={doc} />
    </div>
  );
}
