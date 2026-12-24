import { useState, useCallback } from "react";
import { formatLineMontantHTDisplay } from "../utils/invoiceAmounts";
import { KPPAY_ID } from "../services/kppayService";
import { getDefaultTax } from "../services/fiscalConfigService";

function todayIso() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function toIsoDate(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return "";
}

export function addDaysToIsoDate(iso, delai) {
  const base = toIsoDate(iso) || todayIso();
  const days = Number(String(delai || "").match(/\d+/)?.[0] || 0);
  const [y, m, d] = base.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function taxDefaults() {
  const tax = getDefaultTax();
  return {
    taxId: tax.id || "",
    taxNom: tax.nom || "",
    tva: String(tax.taux || "0"),
  };
}

function normalizeRowForForm(r, i, fallbackTax) {
  const id = r.id ?? Date.now() + i + Math.random();
  const tva = String(r.tva ?? r.taxe ?? fallbackTax.tva).trim();
  const next = {
    id,
    produitId: r.produitId ?? null,
    nom: r.nom ?? "",
    prixUnitaire: String(r.prixUnitaire ?? r.prix ?? "").trim(),
    quantite: String(r.quantite ?? "").trim(),
    taxId: r.taxId ?? fallbackTax.taxId ?? "",
    taxNom: r.taxNom ?? fallbackTax.taxNom ?? "",
    tva,
    montantHT: "",
  };
  next.montantHT = formatLineMontantHTDisplay(next);
  return next;
}

const createEmptyRow = (tax = taxDefaults()) => ({
  id: Date.now() + Math.random(),
  produitId: null,
  nom: "",
  prixUnitaire: "",
  quantite: "",
  taxId: tax.taxId || "",
  taxNom: tax.taxNom || "",
  tva: String(tax.tva || "0"),
  montantHT: "",
});

/**
 * Hook formulaire de facture.
 * Centralise l'état: client, lignes produits, description, code promo / rabais global.
 */
export function useInvoiceForm(initialRows = 1) {
  const initialTax = taxDefaults();
  const [clientName, setClientName] = useState("");
  /** Client choisi en base (hydraté après sélection dans la liste). */
  const [selectedClient, setSelectedClient] = useState(null);
  /** Entrepôt de la facture : celui du client par défaut, modifiable sans toucher à la fiche. */
  const [entrepotId, setEntrepotId] = useState("");
  const [rows, setRows] = useState(
    Array.from({ length: Math.max(1, initialRows) }, () =>
      createEmptyRow(initialTax),
    ),
  );
  const [description, setDescription] = useState("");
  const [codePromo, setCodePromo] = useState("");
  /** Rabais global en FCFA (déduit du TTC). */
  const [rabaisFcfa, setRabaisFcfa] = useState("");
  const [dateFacture, setDateFacture] = useState(() => todayIso());
  const [dateEcheance, setDateEcheance] = useState(() => todayIso());
  const [echeanceCustom, setEcheanceCustom] = useState(false);
  const [conditionId, setConditionId] = useState("");
  const [canalKind, setCanalKind] = useState("");
  const [modeId, setModeId] = useState("");
  const [passerelleId, setPasserelleId] = useState("");
  const [compteId, setCompteId] = useState("");
  const [afficherCompte, setAfficherCompte] = useState(true);

  const addRow = () => setRows((prev) => [...prev, createEmptyRow(taxDefaults())]);

  const removeRow = (id) => {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.id !== id)));
  };

  const updateRow = (id, field, value) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const next = { ...r, [field]: value };
        if (field === "nom") next.produitId = null;
        if (field !== "montantHT") {
          next.montantHT = formatLineMontantHTDisplay(next);
        }
        return next;
      }),
    );
  };

  /** Applique une taxe du catalogue fiscal sur une ligne. */
  const updateRowTax = (id, tax) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const next = {
          ...r,
          taxId: tax?.id || "",
          taxNom: tax?.nom || "",
          tva: String(tax?.taux ?? "0"),
        };
        next.montantHT = formatLineMontantHTDisplay(next);
        return next;
      }),
    );
  };

  /** Lie la ligne à un produit du catalogue : nom et prix repris, quantité conservée. */
  const applyProduitToRow = (id, produit) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const next = {
          ...r,
          produitId: produit.id,
          nom: produit.name,
          prixUnitaire: String(produit.price ?? "").replace(/[^\d.,-]/g, "") || r.prixUnitaire,
          quantite: r.quantite || "1",
        };
        next.montantHT = formatLineMontantHTDisplay(next);
        return next;
      }),
    );
  };

  const reset = () => {
    setClientName("");
    setSelectedClient(null);
    setEntrepotId("");
    setDescription("");
    setCodePromo("");
    setRabaisFcfa("");
    const today = todayIso();
    setDateFacture(today);
    setDateEcheance(today);
    setEcheanceCustom(false);
    setConditionId("");
    setCanalKind("");
    setModeId("");
    setPasserelleId("");
    setCompteId("");
    setAfficherCompte(true);
    setRows([createEmptyRow(taxDefaults())]);
  };

  /**
   * Préremplit le formulaire depuis une facture existante (édition).
   * @param {{ clientName?: string, selectedClient?: object|null, rows?: Array, description?: string, codePromo?: string, rabaisFcfa?: string }} payload
   */
  const hydrateFromEdit = useCallback((payload) => {
    if (!payload) return;
    const fallback = taxDefaults();
    setClientName(payload.clientName ?? "");
    setSelectedClient(payload.selectedClient ?? null);
    setEntrepotId(
      payload.entrepotId !== undefined
        ? payload.entrepotId || ""
        : payload.selectedClient?.entrepotId || "",
    );
    const raw = payload.rows?.length
      ? payload.rows
      : [createEmptyRow(fallback)];
    setRows(raw.map((r, i) => normalizeRowForForm(r, i, fallback)));
    setDescription(payload.description ?? "");
    setCodePromo(payload.codePromo ?? "");
    setRabaisFcfa(payload.rabaisFcfa ?? "");
    const issueIso = toIsoDate(payload.dateFacture ?? payload.dateIso ?? payload.date) || todayIso();
    const dueIso = toIsoDate(payload.dateEcheance) || issueIso;
    setDateFacture(issueIso);
    setDateEcheance(dueIso >= issueIso ? dueIso : issueIso);
    setEcheanceCustom(Boolean(payload.dateEcheance));
    setConditionId(payload.conditionId ?? payload.paiement?.conditionId ?? "");
    const paiement = payload.paiement || {};
    setCanalKind(
      payload.canalKind ??
        paiement.canalKind ??
        (paiement.passerelleId
          ? "passerelle"
          : paiement.modeId
            ? "mode"
            : ""),
    );
    const usesPasserelle = Boolean(
      payload.canalKind === "passerelle" ||
        paiement.canalKind === "passerelle" ||
        paiement.passerelleId,
    );
    setModeId(payload.modeId ?? paiement.modeId ?? "");
    setPasserelleId(usesPasserelle ? KPPAY_ID : "");
    setCompteId(payload.compteId ?? payload.paiement?.compteId ?? "");
    setAfficherCompte(
      payload.afficherCompte ?? payload.paiement?.afficherCompte ?? true,
    );
  }, []);

  return {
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
    reset,
    hydrateFromEdit,
  };
}
