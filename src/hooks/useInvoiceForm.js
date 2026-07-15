import { useState, useCallback } from "react";
import { formatLineMontantHTDisplay } from "../utils/invoiceAmounts";

function normalizeRowForForm(r, i) {
  const id = r.id ?? Date.now() + i + Math.random();
  const next = {
    id,
    nom: r.nom ?? "",
    prixUnitaire: String(r.prixUnitaire ?? r.prix ?? "").trim(),
    quantite: String(r.quantite ?? "").trim(),
    tva: String(r.tva ?? r.taxe ?? "18").trim(),
    montantHT: "",
  };
  next.montantHT = formatLineMontantHTDisplay(next);
  return next;
}

const createEmptyRow = () => ({
  id: Date.now() + Math.random(),
  nom: "",
  prixUnitaire: "",
  quantite: "",
  tva: "18",
  montantHT: "",
});

/**
 * Hook formulaire de facture.
 * Centralise l'état: client, lignes produits, description, code promo / rabais global.
 */
export function useInvoiceForm(initialRows = 1) {
  const [clientName, setClientName] = useState("");
  /** Client choisi en base (hydraté après sélection dans la liste). */
  const [selectedClient, setSelectedClient] = useState(null);
  const [rows, setRows] = useState(
    Array.from({ length: Math.max(1, initialRows) }, () => createEmptyRow())
  );
  const [description, setDescription] = useState("");
  const [codePromo, setCodePromo] = useState("");
  /** Rabais global en FCFA (déduit du TTC). */
  const [rabaisFcfa, setRabaisFcfa] = useState("");

  const addRow = () => setRows((prev) => [...prev, createEmptyRow()]);

  const removeRow = (id) => {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.id !== id)));
  };

  const updateRow = (id, field, value) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const next = { ...r, [field]: value };
        if (field !== "montantHT") {
          next.montantHT = formatLineMontantHTDisplay(next);
        }
        return next;
      })
    );
  };

  const updateSelectedEntrepot = (entrepotId) => {
    setSelectedClient((prev) => (prev ? { ...prev, entrepotId } : null));
  };

  const reset = () => {
    setClientName("");
    setSelectedClient(null);
    setDescription("");
    setCodePromo("");
    setRabaisFcfa("");
    setRows([createEmptyRow()]);
  };

  /**
   * Préremplit le formulaire depuis une facture existante (édition).
   * @param {{ clientName?: string, selectedClient?: object|null, rows?: Array, description?: string, codePromo?: string, rabaisFcfa?: string }} payload
   */
  const hydrateFromEdit = useCallback((payload) => {
    if (!payload) return;
    setClientName(payload.clientName ?? "");
    setSelectedClient(payload.selectedClient ?? null);
    const raw = payload.rows?.length ? payload.rows : [createEmptyRow()];
    setRows(raw.map((r, i) => normalizeRowForForm(r, i)));
    setDescription(payload.description ?? "");
    setCodePromo(payload.codePromo ?? "");
    setRabaisFcfa(payload.rabaisFcfa ?? "");
  }, []);

  return {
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
    reset,
    hydrateFromEdit,
  };
}
