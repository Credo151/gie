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

/**
 * Client tel qu'il figure sur la facture : coordonnées figées à l'émission
 * (`clientSnapshot`), complétées par la fiche actuelle pour les anciennes factures.
 */
export function invoiceClientView(detail, client) {
  const snapshot = detail?.clientSnapshot;
  if (!snapshot && !client) return null;
  const view = { ...(client || {}) };
  for (const key of ["nom", "adresse", "telephone", "email"]) {
    if (snapshot?.[key]) view[key] = snapshot[key];
  }
  if (detail?.entrepotId) view.entrepotId = detail.entrepotId;
  return view;
}

export async function entrepotLabelFor(detail, client) {
  if (detail?.entrepotNom) return detail.entrepotNom;
  const id = detail?.entrepotId || client?.entrepotId;
  if (!id) return "";
  try {
    const ents = await getEntrepots();
    return ents.find((e) => e.id === id)?.label ?? "";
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
    selectedClient: invoiceClientView(detail, client),
    entrepotLabel: await entrepotLabelFor(detail, client),
    rows: detail.lignes,
    description: detail.description || "",
    codePromo: detail.codePromo || "",
    rabaisFcfa: detail.rabaisFcfa || "",
    paiement: detail.paiement || null,
  };
}
