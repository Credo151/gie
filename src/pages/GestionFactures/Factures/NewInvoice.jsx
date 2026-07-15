import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import Breadcrumb from "../../../components/navigation/Breadcrumb";
import { getNouvelleFactureConfig } from "../../../services/nouvelleFactureService";
import { getClients, getClientById, getEntrepots } from "../../../services/clientService";
import { CLIENTS_UPDATED_EVENT } from "../../../services/unifiedClientRegistry";
import { useInvoiceForm } from "../../../hooks/useInvoiceForm";
import {
  InvoiceHeader,
  ClientSearch,
  ClientDetailsCard,
  InvoiceLinesTable,
  InvoiceTotalsSummary,
  InvoiceDescription,
  InvoiceFooterActions,
} from "../../../components/invoices";
import "../../../styles/nouvelle-facture.css";

const baseBreadcrumb = [
  { label: "Gestion des factures", href: "/gestion-factures" },
  { label: "Factures", href: "/gestion-factures/factures/gerer" },
];

const DEFAULT_CONFIG = {
  title: "Ajouter une facture",
  clientSection: { label: "Recherche le client", placeholder: "Nom du client" },
  clientDetails: {
    title: "Détails du client",
    nom: "Nom du client",
    adresse: "Adresse du client",
    telephone: "Téléphone du client",
    email: "Adresse e-mail du client",
    entrepot: "Entrepôt",
  },
  productTable: {
    columns: [
      "Nom de l'article",
      "Prix unitaire (PU)",
      "Quantité",
      "TVA %",
      "Montant HT",
      "Action",
    ],
  },
  totalsLabels: {
    totalHT: "Total HT",
    montantTVA: "Montant TVA",
    codePromoLine: "Code Promo",
    codePromoPlaceholder: "Code promo",
    montantPlaceholder: "Montant (FCFA)",
    montantTTC: "Montant TTC",
  },
  productRow: {
    nomPlaceholder: "Nom de l'article",
    prixUnitairePlaceholder: "PU",
    quantitePlaceholder: "Qté",
    tvaPlaceholder: "18",
    descriptionPlaceholder: "Description de la facture (note, conditions…)",
  },
  buttons: {
    addLine: "Ajouter une ligne",
    previewInvoice: "Visualiser la facture",
    createProduct: "Créer un produit",
  },
};

export default function NewInvoice() {
  const navigate = useNavigate();
  const location = useLocation();
  const editInvoice = location.state?.editInvoice;

  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [clients, setClients] = useState([]);
  const [entrepotOptions, setEntrepotOptions] = useState([]);

  const {
    clientName,
    setClientName,
    selectedClient,
    setSelectedClient,
    updateSelectedEntrepot,
    rows,
    addRow,
    removeRow,
    updateRow,
    description,
    setDescription,
    codePromo,
    setCodePromo,
    rabaisFcfa,
    setRabaisFcfa,
    hydrateFromEdit,
  } = useInvoiceForm();

  useEffect(() => {
    if (!editInvoice) return;
    hydrateFromEdit(editInvoice);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- on réagit à l'id facture (navigation)
  }, [editInvoice?.factureId, hydrateFromEdit]);

  useEffect(() => {
    getNouvelleFactureConfig()
      .then((c) =>
        setConfig({
          ...DEFAULT_CONFIG,
          ...c,
          buttons: { ...DEFAULT_CONFIG.buttons, ...c.buttons },
          totalsLabels: { ...DEFAULT_CONFIG.totalsLabels, ...c.totalsLabels },
          clientDetails: { ...DEFAULT_CONFIG.clientDetails, ...c.clientDetails },
          clientSection: { ...DEFAULT_CONFIG.clientSection, ...c.clientSection },
          productRow: { ...DEFAULT_CONFIG.productRow, ...c.productRow },
          productTable: { ...DEFAULT_CONFIG.productTable, ...c.productTable },
        })
      )
      .catch(() => {});
  }, []);

  useEffect(() => {
    const loadClients = () => {
      getClients()
        .then(setClients)
        .catch(() => setClients([]));
    };
    loadClients();
    window.addEventListener(CLIENTS_UPDATED_EVENT, loadClients);
    return () => window.removeEventListener(CLIENTS_UPDATED_EVENT, loadClients);
  }, []);

  useEffect(() => {
    getEntrepots()
      .then(setEntrepotOptions)
      .catch(() => setEntrepotOptions([]));
  }, []);

  /** Si le nom est vidé ou modifié par rapport au client choisi, on invalide la sélection. */
  const handleClientNameChange = useCallback(
    (name) => {
      setClientName(name);
      setSelectedClient((prev) => {
        if (!prev) return null;
        if (!name.trim()) return null;
        return name.trim() === (prev.nom || "").trim() ? prev : null;
      });
    },
    [setClientName, setSelectedClient]
  );

  /**
   * Hydrate le client depuis la BDD (GET /clients/:id) pour coller au mode API
   * même si la liste d'autocomplete était partielle.
   */
  const handleSelectClientFromList = useCallback(
    async (clientFromList) => {
      if (!clientFromList?.id) return;
      try {
        const full = await getClientById(clientFromList.id);
        setClientName(full.nom);
        setSelectedClient(full);
      } catch (e) {
        console.error(e);
      }
    },
    [setClientName, setSelectedClient]
  );

  const handleCreate = () => {
    console.log({
      clientId: selectedClient?.id,
      clientName,
      selectedClient,
      rows,
      description,
      codePromo,
      rabaisFcfa,
    });
    navigate("/gestion-factures/factures/gerer");
  };

  const handlePreview = () => {
    const entrepotLabel =
      entrepotOptions.find((e) => e.id === selectedClient?.entrepotId)?.label ?? "";
    navigate("/gestion-factures/factures/visualiser", {
      state: {
        clientName,
        selectedClient,
        entrepotLabel,
        rows,
        description,
        codePromo,
        rabaisFcfa,
      },
    });
  };

  const { clientSection, clientDetails, productTable, productRow, buttons, totalsLabels } = config;

  const breadcrumbItems = useMemo(
    () => [
      ...baseBreadcrumb,
      { label: editInvoice ? "Modifier la facture" : "Nouvelle facture", active: true },
    ],
    [editInvoice]
  );

  const pageTitle = editInvoice ? "Modifier la facture" : config.title;

  return (
    <div className="nouvelle-facture-page" style={{ padding: "8px 20px" }}>
      <Breadcrumb items={breadcrumbItems} />

      <div className="nouvelle-facture-container" style={{ marginTop: 24 }}>
        <InvoiceHeader
          title={pageTitle}
          onBack={() => navigate(-1)}
          primaryActionLabel={buttons?.createProduct}
          onPrimaryAction={handleCreate}
        />

        <hr className="nouvelle-facture-separator" />

        <div className="nouvelle-facture-client-block">
          <ClientSearch
            label={clientSection?.label}
            placeholder={clientSection?.placeholder}
            value={clientName}
            onChange={handleClientNameChange}
            suggestions={clients}
            onSelectClient={handleSelectClientFromList}
          />

          <ClientDetailsCard
            client={selectedClient}
            labels={clientDetails}
            entrepotOptions={entrepotOptions}
            onEntrepotChange={updateSelectedEntrepot}
          />
        </div>

        <InvoiceLinesTable
          columns={productTable?.columns}
          rows={rows}
          productRowConfig={productRow}
          onChangeRow={updateRow}
          onRemoveRow={removeRow}
        />

        <div className="nouvelle-facture-add-line-row">
          <button type="button" className="nouvelle-facture-btn-add" onClick={addRow}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            {buttons?.addLine ?? buttons?.addProduct ?? "Ajouter une ligne"}
          </button>
        </div>

        <InvoiceTotalsSummary
          rows={rows}
          codePromo={codePromo}
          rabaisFcfa={rabaisFcfa}
          onCodePromoChange={setCodePromo}
          onRabaisChange={setRabaisFcfa}
          labels={totalsLabels}
        />

        <InvoiceDescription
          placeholder={productRow?.descriptionPlaceholder}
          value={description}
          onChange={setDescription}
        />

        <InvoiceFooterActions previewLabel={buttons?.previewInvoice} onPreview={handlePreview} />
      </div>
    </div>
  );
}
