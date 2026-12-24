import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import Breadcrumb from "../../../components/navigation/Breadcrumb";
import { getNouvelleFactureConfig } from "../../../services/nouvelleFactureService";
import {
  getClients,
  getClientById,
  getEntrepots,
  updateClient,
} from "../../../services/clientService";
import { CLIENTS_UPDATED_EVENT } from "../../../services/unifiedClientRegistry";
import { addDaysToIsoDate, useInvoiceForm } from "../../../hooks/useInvoiceForm";
import {
  InvoiceHeader,
  ClientSearch,
  ClientDetailsCard,
  InvoiceLinesTable,
  InvoiceTotalsSummary,
  InvoiceDescription,
  InvoiceFooterActions,
  InvoicePaymentFields,
} from "../../../components/invoices";
import { createFacture, sendFactureLienPaiement, updateFacture } from "../../../services/factureService";
import { getPaiementConfig, loadPaiementConfig } from "../../../services/paiementConfigService";
import { listProduits } from "../../../services/produitsService";
import { getKppayConfig, kppayAsPasserelle, KPPAY_ID } from "../../../services/kppayService";
import { getDefaultTaxRate, getActiveTaxes, getFiscalConfig } from "../../../services/fiscalConfigService";
import {
  findPaiementConfigItem,
  snapshotInvoicePaiement,
} from "../../../utils/invoicePayment";
import { computeInvoiceTotals } from "../../../utils/invoiceAmounts";
import {
  formatCurrency,
  resolveClientCurrency,
  resolveCompanyCurrency,
} from "../../../utils/currency";
import { getExchangeRates } from "../../../services/exchangeRateService";
import "../../../styles/nouvelle-facture.css";

const baseBreadcrumb = [
  { label: "Gestion des factures", href: "/admin/gestion-factures" },
  { label: "Factures", href: "/admin/gestion-factures/factures/gerer" },
];

function hasCreatedLine(rows) {
  return (Array.isArray(rows) ? rows : []).some((row) =>
    String(row?.nom || "").trim(),
  );
}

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
      "Taxe",
      "Montant HT",
      "Action",
    ],
  },
  totalsLabels: {
    totalHT: "Total HT",
    montantTVA: "Montant taxes",
    codePromoLine: "Code Promo",
    codePromoPlaceholder: "Code promo",
    montantPlaceholder: "Montant",
    montantTTC: "Montant TTC",
  },
  productRow: {
    nomPlaceholder: "Nom de l'article",
    prixUnitairePlaceholder: "PU",
    quantitePlaceholder: "Qté",
    tvaPlaceholder: getDefaultTaxRate(),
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
  const [produits, setProduits] = useState([]);

  const {
    clientName,
    setClientName,
    selectedClient,
    setSelectedClient,
    entrepotId,
    setEntrepotId,
    rows,
    addRow,
    removeRow,
    updateRow,
    updateRowTax,
    applyProduitToRow,
    description,
    setDescription,
    codePromo,
    setCodePromo,
    rabaisFcfa,
    setRabaisFcfa,
    dateFacture,
    setDateFacture,
    dateEcheance,
    setDateEcheance,
    echeanceCustom,
    setEcheanceCustom,
    conditionId,
    setConditionId,
    canalKind,
    setCanalKind,
    modeId,
    setModeId,
    passerelleId,
    setPasserelleId,
    compteId,
    setCompteId,
    afficherCompte,
    setAfficherCompte,
    hydrateFromEdit,
  } = useInvoiceForm();

  const [kppay, setKppay] = useState(null);
  const fiscalConfig = getFiscalConfig();
  const taxOptions = getActiveTaxes();
  const invoiceCurrency = resolveCompanyCurrency(fiscalConfig);
  const clientCurrency = resolveClientCurrency(selectedClient);
  const [exchange, setExchange] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getExchangeRates().then((rates) => {
      if (!cancelled) setExchange(rates);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const [paiementBase, setPaiementBase] = useState(() => getPaiementConfig());

  useEffect(() => {
    let cancelled = false;
    loadPaiementConfig()
      .then((next) => {
        if (!cancelled) setPaiementBase(next);
      })
      .catch(() => {});
    listProduits({ status: "Actif" })
      .then((list) => {
        if (!cancelled) setProduits(Array.isArray(list) ? list : []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const paiementConfig = useMemo(() => {
    const gateway = kppayAsPasserelle(kppay);
    return { ...paiementBase, passerelles: gateway ? [gateway] : [] };
  }, [paiementBase, kppay]);

  useEffect(() => {
    getKppayConfig()
      .then(setKppay)
      .catch(() => setKppay(null));
  }, []);

  useEffect(() => {
    if (canalKind === "passerelle" && kppayAsPasserelle(kppay)) {
      setPasserelleId(KPPAY_ID);
    }
  }, [canalKind, kppay, setPasserelleId]);

  useEffect(() => {
    if (!editInvoice) return;
    hydrateFromEdit(editInvoice);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reprise après aperçu / édition
  }, [editInvoice?.factureId, editInvoice?.resumeKey, hydrateFromEdit]);

  useEffect(() => {
    const defaultTva = getDefaultTaxRate();
    getNouvelleFactureConfig()
      .then((c) =>
        setConfig({
          ...DEFAULT_CONFIG,
          ...c,
          buttons: { ...DEFAULT_CONFIG.buttons, ...c.buttons },
          totalsLabels: { ...DEFAULT_CONFIG.totalsLabels, ...c.totalsLabels },
          clientDetails: { ...DEFAULT_CONFIG.clientDetails, ...c.clientDetails },
          clientSection: { ...DEFAULT_CONFIG.clientSection, ...c.clientSection },
          productRow: {
            ...DEFAULT_CONFIG.productRow,
            ...c.productRow,
            tvaPlaceholder: defaultTva,
          },
          productTable: {
            ...DEFAULT_CONFIG.productTable,
            ...c.productTable,
            columns: DEFAULT_CONFIG.productTable.columns,
          },
        })
      )
      .catch(() => {
        setConfig((prev) => ({
          ...prev,
          productRow: { ...prev.productRow, tvaPlaceholder: defaultTva },
        }));
      });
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
        setEntrepotId(full.entrepotId || "");
      } catch (e) {
        console.error(e);
      }
    },
    [setClientName, setSelectedClient, setEntrepotId]
  );

  /** Correction rapide de la fiche client depuis la facture (enregistrée dans le CRM). */
  const handleSaveClient = useCallback(
    async (patch) => {
      if (!selectedClient?.id) return;
      const updated = await updateClient(selectedClient.id, patch);
      const merged = { ...selectedClient, ...updated };
      setSelectedClient(merged);
      setClientName(merged.nom || patch.nom);
    },
    [selectedClient, setSelectedClient, setClientName]
  );

  const [saving, setSaving] = useState(false);
  const [draftId, setDraftId] = useState(editInvoice?.factureId ?? null);
  const [draftNumero, setDraftNumero] = useState(editInvoice?.factureNumero ?? "");
  const [savedStatut, setSavedStatut] = useState(editInvoice?.statut ?? null);
  const [draftSavedAt, setDraftSavedAt] = useState(null);
  const draftIdRef = useRef(draftId);
  const savingDraftRef = useRef(false);
  draftIdRef.current = draftId;

  useEffect(() => {
    if (!editInvoice?.factureId) return;
    setDraftId(editInvoice.factureId);
    setDraftNumero(editInvoice.factureNumero || "");
    setSavedStatut(editInvoice.statut || null);
  }, [editInvoice?.factureId, editInvoice?.factureNumero, editInvoice?.statut]);

  const handleDateFactureChange = useCallback(
    (nextDate) => {
      setDateFacture(nextDate);
      if (!echeanceCustom) {
        const cond = findPaiementConfigItem(paiementConfig.conditions, conditionId);
        setDateEcheance(addDaysToIsoDate(nextDate, cond?.delai));
      } else if (dateEcheance && nextDate && dateEcheance < nextDate) {
        setDateEcheance(nextDate);
      }
    },
    [conditionId, dateEcheance, echeanceCustom, paiementConfig.conditions, setDateEcheance, setDateFacture],
  );

  const handleConditionChange = useCallback(
    (nextCondId) => {
      setConditionId(nextCondId);
      setEcheanceCustom(false);
      const cond = findPaiementConfigItem(paiementConfig.conditions, nextCondId);
      setDateEcheance(addDaysToIsoDate(dateFacture, cond?.delai));
    },
    [dateFacture, paiementConfig.conditions, setConditionId, setDateEcheance, setEcheanceCustom],
  );

  const handleDateEcheanceChange = useCallback(
    (nextDue) => {
      setDateEcheance(nextDue);
      setEcheanceCustom(Boolean(nextDue));
    },
    [setDateEcheance, setEcheanceCustom],
  );

  const buildInvoicePayload = useCallback(
    (statut) => {
      const client = (clientName || selectedClient?.nom || "").trim();
      const { montantTTC } = computeInvoiceTotals(rows, rabaisFcfa);
      const paiement = snapshotInvoicePaiement({
        condition: findPaiementConfigItem(paiementConfig.conditions, conditionId),
        canalKind,
        mode: findPaiementConfigItem(paiementConfig.modes, modeId),
        passerelle: findPaiementConfigItem(
          paiementConfig.passerelles,
          passerelleId,
        ),
        compte: findPaiementConfigItem(paiementConfig.comptes, compteId),
        afficherCompte,
        factureRef: draftNumero || editInvoice?.factureNumero || "",
        existing: editInvoice?.paiement,
      });
      return {
        client,
        clientId: selectedClient?.id ?? null,
        clientName: client,
        entrepotId: entrepotId || null,
        dateIso: dateFacture,
        dateEcheance,
        description,
        codePromo,
        rabaisFcfa,
        lignes: rows,
        rows,
        total: formatCurrency(montantTTC, invoiceCurrency),
        devise: invoiceCurrency,
        statut,
        paiement,
      };
    },
    [
      clientName,
      selectedClient,
      entrepotId,
      dateFacture,
      dateEcheance,
      rows,
      rabaisFcfa,
      paiementConfig,
      conditionId,
      canalKind,
      modeId,
      passerelleId,
      compteId,
      afficherCompte,
      draftNumero,
      editInvoice,
      description,
      codePromo,
      invoiceCurrency,
    ],
  );

  /** Auto-brouillon dès qu’un client est choisi et qu’une 1re ligne est renseignée. */
  useEffect(() => {
    const clientOk = Boolean(selectedClient?.id);
    const lineOk = hasCreatedLine(rows);
    if (!clientOk || !lineOk) return;
    if (savedStatut && savedStatut !== "Brouillon") return;

    const timer = setTimeout(async () => {
      if (savingDraftRef.current || saving) return;
      savingDraftRef.current = true;
      const payload = buildInvoicePayload("Brouillon");
      try {
        const id = draftIdRef.current;
        if (id) {
          await updateFacture(id, payload);
          setDraftSavedAt(Date.now());
        } else {
          const created = await createFacture(payload);
          draftIdRef.current = created.id;
          setDraftId(created.id);
          setDraftNumero(created.facture || "");
          setSavedStatut("Brouillon");
          setDraftSavedAt(Date.now());
        }
      } catch (err) {
        console.error(err);
      } finally {
        savingDraftRef.current = false;
      }
    }, 700);

    return () => clearTimeout(timer);
  }, [
    selectedClient?.id,
    entrepotId,
    rows,
    description,
    codePromo,
    rabaisFcfa,
    dateFacture,
    dateEcheance,
    conditionId,
    canalKind,
    modeId,
    passerelleId,
    compteId,
    afficherCompte,
    buildInvoicePayload,
    savedStatut,
    saving,
  ]);

  const handleCreate = async () => {
    if (saving) return;
    const client = (clientName || selectedClient?.nom || "").trim();
    if (!client) {
      window.alert("Veuillez renseigner un client.");
      return;
    }

    const payload = buildInvoicePayload("En attente");

    setSaving(true);
    try {
      let saved;
      const id = draftIdRef.current || editInvoice?.factureId;
      if (id) {
        saved = await updateFacture(id, payload);
      } else {
        saved = await createFacture(payload);
      }
      setSavedStatut(saved?.statut || "En attente");
      if (saved?.id && payload.paiement?.passerelleId) {
        const nextPaiement = snapshotInvoicePaiement({
          condition: findPaiementConfigItem(paiementConfig.conditions, conditionId),
          canalKind,
          mode: findPaiementConfigItem(paiementConfig.modes, modeId),
          passerelle: findPaiementConfigItem(paiementConfig.passerelles, passerelleId),
          compte: findPaiementConfigItem(paiementConfig.comptes, compteId),
          afficherCompte,
          factureRef: saved.facture,
          existing: saved.paiement || payload.paiement,
        });
        if (nextPaiement.lienPaiement !== saved.paiement?.lienPaiement) {
          saved = await updateFacture(saved.id, { paiement: nextPaiement });
        }
      }
      if (
        selectedClient?.email &&
        (saved?.paiement?.passerelleId || saved?.paiement?.modeId)
      ) {
        try {
          await sendFactureLienPaiement(saved.id, {
            to: selectedClient.email,
            clientName: client,
          });
        } catch (mailErr) {
          console.error(mailErr);
        }
      }
      navigate("/admin/gestion-factures/factures/gerer");
    } catch (e) {
      console.error(e);
      window.alert(e?.message || "Impossible d'enregistrer la facture.");
    } finally {
      setSaving(false);
    }
  };

  const handlePreview = () => {
    const entrepotLabel = entrepotOptions.find((e) => e.id === entrepotId)?.label ?? "";
    const paiement = snapshotInvoicePaiement({
      condition: findPaiementConfigItem(paiementConfig.conditions, conditionId),
      canalKind,
      mode: findPaiementConfigItem(paiementConfig.modes, modeId),
      passerelle: findPaiementConfigItem(paiementConfig.passerelles, passerelleId),
      compte: findPaiementConfigItem(paiementConfig.comptes, compteId),
      afficherCompte,
      factureRef: draftNumero || editInvoice?.factureNumero || "",
      existing: editInvoice?.paiement,
    });
    const resumeForm = {
      factureId: draftId || editInvoice?.factureId || null,
      factureNumero: draftNumero || editInvoice?.factureNumero || "",
      statut: savedStatut || (draftId ? "Brouillon" : ""),
      resumeKey: Date.now(),
      clientName,
      selectedClient,
      entrepotId,
      rows,
      description,
      codePromo,
      rabaisFcfa,
      dateFacture,
      dateEcheance,
      conditionId,
      canalKind,
      modeId,
      passerelleId,
      compteId,
      afficherCompte,
      paiement,
    };
    /* Conserve le formulaire dans l’historique pour un retour navigateur. */
    navigate(".", { replace: true, state: { editInvoice: resumeForm } });
    navigate("/admin/gestion-factures/factures/visualiser", {
      state: {
        fromCreate: true,
        resumeForm,
        factureId: resumeForm.factureId,
        factureNumero: resumeForm.factureNumero,
        date: dateFacture,
        dateEcheance,
        statut: resumeForm.statut,
        clientName,
        selectedClient,
        entrepotLabel,
        rows,
        description,
        codePromo,
        rabaisFcfa,
        paiement,
        mentionsFacture: fiscalConfig.mentions?.facture || "",
        fiscalGeneral: fiscalConfig.general || null,
      },
    });
  };

  const { clientSection, clientDetails, productTable, productRow, buttons, totalsLabels } = config;

  const breadcrumbItems = useMemo(
    () => [
      ...baseBreadcrumb,
      {
        label: editInvoice
          ? savedStatut === "Brouillon"
            ? "Modifier le brouillon"
            : "Modifier la facture"
          : draftId
            ? "Brouillon"
            : "Nouvelle facture",
        active: true,
      },
    ],
    [editInvoice, draftId, savedStatut],
  );

  const pageTitle = editInvoice
    ? savedStatut === "Brouillon" || !savedStatut
      ? "Modifier le brouillon"
      : "Modifier la facture"
    : draftId
      ? "Brouillon de facture"
      : config.title;

  const primaryLabel = saving
    ? "Enregistrement…"
    : draftId || editInvoice
      ? savedStatut === "Brouillon" || !savedStatut
        ? "Valider la facture"
        : "Enregistrer"
      : "Créer la facture";

  return (
    <div className="nouvelle-facture-page" style={{ padding: "8px 20px" }}>
      <Breadcrumb items={breadcrumbItems} />

      <div className="nouvelle-facture-container" style={{ marginTop: 24 }}>
        <InvoiceHeader
          title={pageTitle}
          onBack={() => navigate("/admin/gestion-factures/factures/gerer")}
          primaryActionLabel={primaryLabel}
          onPrimaryAction={handleCreate}
          primaryDisabled={saving}
        />
        {draftId && (savedStatut === "Brouillon" || draftSavedAt) ? (
          <p className="nouvelle-facture-draft-hint" role="status">
            Brouillon enregistré
            {draftNumero ? ` · ${draftNumero}` : ""}
            {" — "}
            visible dans la liste des factures. Vous pouvez quitter et reprendre plus
            tard.
          </p>
        ) : null}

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
            entrepotId={entrepotId}
            onEntrepotChange={setEntrepotId}
            onSaveClient={selectedClient?.id ? handleSaveClient : undefined}
          />
        </div>

        <InvoiceLinesTable
          columns={productTable?.columns}
          rows={rows}
          productRowConfig={productRow}
          taxOptions={taxOptions}
          produits={produits}
          onChangeRow={updateRow}
          onChangeRowTax={updateRowTax}
          onSelectProduit={applyProduitToRow}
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
          currency={invoiceCurrency}
          targetCurrency={clientCurrency}
          exchange={exchange}
        />

        <InvoicePaymentFields
          config={paiementConfig}
          dateFacture={dateFacture}
          onDateFacture={handleDateFactureChange}
          dateEcheance={dateEcheance}
          onDateEcheance={handleDateEcheanceChange}
          conditionId={conditionId}
          onConditionId={handleConditionChange}
          canalKind={canalKind}
          onCanalKind={setCanalKind}
          modeId={modeId}
          onModeId={setModeId}
          passerelleId={passerelleId}
          onPasserelleId={setPasserelleId}
          compteId={compteId}
          onCompteId={setCompteId}
          afficherCompte={afficherCompte}
          onAfficherCompte={setAfficherCompte}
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
