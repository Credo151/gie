/**
 * Factures vues depuis le CRM (fiche client, fiche groupe) : statuts,
 * synthèse financière et données d'aperçu, alignées sur la liste des factures.
 */
import { parseAmountFr } from "./invoiceAmounts";
import { getEntrepots } from "../services/clientService";

export const INVOICE_STATUT_VARIANT = {
  Payé: "success",
  Payée: "success",
  "Partiellement payée": "info",
  Créditée: "outline",
  "En attente": "warning",
  Brouillon: "default",
  Refusée: "error",
};

const NOT_ISSUED = new Set(["Brouillon", "Refusée"]);
const SETTLED = new Set(["Payé", "Payée"]);

const finite = (value) => {
  const n = Number(value);
  return value != null && value !== "" && Number.isFinite(n) ? n : null;
};

/**
 * Dépenses = encaissé, total dû = solde restant, remise = rabais des factures émises.
 * L'API fournit `totalEncaisse` et `solde` (avoirs et paiements partiels inclus) ;
 * les données de démo n'ont que le statut.
 * @returns {{ paid: number, due: number, discount: number }}
 */
export function computeInvoiceTotals(invoices) {
  let paid = 0;
  let due = 0;
  let discount = 0;
  for (const f of invoices || []) {
    const statut = String(f.statut || "").trim();
    if (NOT_ISSUED.has(statut)) continue;
    const amount = finite(f.montantTtc) ?? parseAmountFr(f.total);
    const encaisse = finite(f.totalEncaisse);
    const solde = finite(f.solde);
    paid += encaisse ?? (SETTLED.has(statut) ? amount : 0);
    due += solde ?? (statut === "En attente" ? amount : 0);
    discount += finite(f.rabaisMontant) ?? parseAmountFr(f.rabaisFcfa || "");
  }
  return { paid, due, discount };
}

async function entrepotLabelFor(client) {
  if (!client?.entrepotId) return "";
  try {
    const ents = await getEntrepots();
    return ents.find((e) => e.id === client.entrepotId)?.label ?? "";
  } catch {
    return "";
  }
}

/** État de navigation de l'aperçu facture (même contenu que depuis la liste des factures). */
export async function buildInvoicePreviewState(detail, facture, client) {
  return {
    factureId: detail.id,
    factureNumero: detail.facture || facture.facture || "",
    reference: detail.nom || "",
    date: detail.dateIso || detail.date || facture.date || "",
    dateEcheance: detail.dateEcheance || facture.dateEcheance || "",
    statut: detail.statut || facture.statut || "",
    clientName: detail.client || facture.client,
    selectedClient: client || null,
    entrepotLabel: await entrepotLabelFor(client),
    rows: detail.lignes,
    description: detail.description || "",
    codePromo: detail.codePromo || "",
    rabaisFcfa: detail.rabaisFcfa || "",
    paiement: detail.paiement || null,
  };
}
