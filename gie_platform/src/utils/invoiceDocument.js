import {
  computeInvoiceTotals,
  computeLineMontantHT,
  parseAmountFr,
} from "./invoiceAmounts";
import {
  convertCurrency,
  formatCurrency,
  formatRate,
  resolveClientCurrency,
  resolveCompanyCurrency,
} from "./currency";
import { countryDisplayLabel } from "./countryFlag";
import {
  CAT_BANCAIRE,
  CAT_CARTE,
  CAT_CHEQUE,
  CAT_ESPECES,
  CAT_MOBILE,
  buildInvoicePublicUrl,
  formatCompteNumero,
} from "./invoicePayment";

const PAID_STATUS = "Payé";

export const INVOICE_TERMS = [
  "Les frais bancaires et frais d'intermédiaires sont à la charge du client facturé.",
  "Le montant total de la facture doit être reçu intégralement.",
  "Toute modification après validation de la facture peut entraîner des frais de modification.",
];

const formatMoney = formatCurrency;

function text(value) {
  return String(value ?? "").trim();
}

function parseInvoiceDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  const raw = text(value);
  const fr = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (fr) return new Date(Number(fr[3]), Number(fr[2]) - 1, Number(fr[1]));
  const parsed = raw ? new Date(raw) : null;
  return parsed && !Number.isNaN(parsed.getTime()) ? parsed : new Date();
}

function formatDate(date) {
  return date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function computeDueDate(issueDate, delai) {
  const days = Number(String(delai || "").match(/\d+/)?.[0] || 0);
  const due = new Date(issueDate);
  due.setDate(due.getDate() + days);
  return due;
}

function contact(label, value) {
  const v = text(value);
  return v ? { label, value: v } : null;
}

/** Émetteur : adresse, ville, PAYS sur des lignes séparées. */
function buildEmitter(entreprise, fiscal) {
  const e = entreprise || {};
  return {
    name: text(e.companyName) || "Entreprise",
    lines: [
      text(e.address),
      text(e.city),
      text(countryDisplayLabel(e.country) || e.country).toUpperCase(),
    ].filter(Boolean),
    contacts: [
      contact("Tél", e.phone),
      contact("Email", e.email),
      contact("N° IFU", fiscal?.general?.numeroFiscal),
    ].filter(Boolean),
  };
}

/** Client : adresse complète (ville et pays compris) sur une seule ligne. */
function buildClient(client, fallbackName) {
  const c = client || {};
  const billing = c.crmExtended?.billing || {};
  const name =
    text(billing.entreprise) || text(c.nom) || text(fallbackName) || "—";
  const address = text(c.adresse) || text(billing.address);
  const missing = [billing.city, billing.country]
    .map(text)
    .filter((part) => part && !address.toLowerCase().includes(part.toLowerCase()));
  return {
    name,
    lines: [[address, ...missing].filter(Boolean).join(" ")].filter(Boolean),
    contacts: [
      contact("Tél", c.telephone),
      contact("Email", c.email),
      contact("N° TVA / IFU client", billing.taxId || c.crmExtended?.other?.nif),
    ].filter(Boolean),
  };
}

function lineTaxLabel(row) {
  const rate = text(row.tva) || text(row.taxe);
  if (!rate) return "—";
  const type = text(row.taxNom) || text(row.taxeNom) || "TVA";
  return `${rate}% ${type}`;
}

function buildLines(rows, devise) {
  const list = Array.isArray(rows) ? rows : [];
  return list.map((row, index) => {
    const hasPrice = text(row.prixUnitaire ?? row.prix) !== "";
    const montant = text(row.montantHT)
      ? parseAmountFr(row.montantHT)
      : computeLineMontantHT(row);
    return {
      id: row.id ?? index,
      produit: text(row.nom) || "—",
      description: text(row.description),
      prix: hasPrice
        ? formatMoney(parseAmountFr(row.prixUnitaire ?? row.prix), devise)
        : "—",
      quantite: text(row.quantite) || "—",
      taxe: lineTaxLabel(row),
      montant: hasPrice || text(row.montantHT) ? formatMoney(montant, devise) : "—",
    };
  });
}

function buildPayment(paiement, companyName) {
  const p = paiement || {};
  const lines = [];
  const add = (label, value) => {
    const v = text(value);
    if (v) lines.push({ label, value: v });
  };

  if (p.modeNom) add("Mode", p.modeNom);

  if (p.modeCategorie === CAT_MOBILE) {
    add("Opérateur", p.modeOperateur);
    add("Numéro", p.modeNumero);
    add("Bénéficiaire", companyName);
  }
  if (p.modeCategorie === CAT_CHEQUE) {
    add("À l'ordre de", p.modeOrdre || companyName);
    add("Adresse d'envoi", p.modeAdresseCheque);
  }
  if (p.modeCategorie === CAT_ESPECES) {
    lines.push({ label: "", value: "Règlement en espèces à nos bureaux." });
  }
  if (p.afficherCompte && p.compteNumero) {
    add("Banque", p.compteBanque);
    add("Titulaire", p.compteTitulaire);
    add("N° de compte / IBAN", formatCompteNumero(p.compteNumero, false));
    add("SWIFT / BIC", p.compteSwift);
    add("Devise", p.compteDevise);
  }
  if (p.passerelleNom) {
    add("Paiement en ligne", p.passerelleNom);
  }
  if (
    !lines.length ||
    p.passerelleNom ||
    p.modeCategorie === CAT_CARTE ||
    (p.modeCategorie === CAT_BANCAIRE && !p.afficherCompte)
  ) {
    lines.push({
      label: "",
      value: "Scannez le QR code pour consulter et régler la facture en ligne.",
    });
  }
  return lines;
}

function buildTotals(rows, rabaisFcfa, codePromo, devise, statut, conversion) {
  const totals = computeInvoiceTotals(rows, rabaisFcfa);
  const list = [
    { label: "Sous-total HT", value: formatMoney(totals.totalHT, devise) },
    { label: "Taxes", value: formatMoney(totals.montantTVA, devise) },
  ];
  if (text(codePromo)) list.push({ label: "Code promo", value: text(codePromo) });
  if (totals.rabais > 0) {
    list.push({ label: "Rabais", value: `- ${formatMoney(totals.rabais, devise)}` });
  }
  list.push({
    label: "Total TTC",
    value: formatMoney(totals.montantTTC, devise),
    strong: true,
  });
  list.push({
    label: "Reste à payer",
    value: formatMoney(statut === PAID_STATUS ? 0 : totals.montantTTC, devise),
    strong: true,
  });
  if (conversion) {
    list.push({
      label: `Total TTC (${conversion.to})`,
      value: formatMoney(conversion.amount, conversion.to),
      strong: true,
    });
  }
  return { rows: list, montantTTC: totals.montantTTC };
}

function formatRateDate(iso) {
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime()) ? formatDate(date) : "";
}

/** Lignes « taux de change » + « montant en devise du client » du cadre de détails. */
function buildConversionDetails(devise, clientCurrency, conversion) {
  if (!clientCurrency || clientCurrency === devise) return [];
  if (!conversion) return [{ label: "Taux de change", value: "indisponible" }];
  const rateDate = formatRateDate(conversion.updatedAt);
  return [
    {
      label: rateDate ? `Taux au ${rateDate}` : "Taux de change",
      value: formatRate(conversion.rate, conversion.from, conversion.to),
    },
    {
      label: `Montant (${conversion.to})`,
      value: formatMoney(conversion.amount, conversion.to),
    },
  ];
}

/** Démo DGI : à remplacer par l'URL de vérification officielle. */
function buildDgi(numero) {
  const digits = text(numero).replace(/\D/g, "") || "0000";
  const ref = `DGI-DEMO-${digits}`;
  return {
    ref,
    url: `https://verify.dgi.demo/facture/${encodeURIComponent(ref)}`,
  };
}

/**
 * Normalise une facture enregistrée (API ou mock) pour {@link buildInvoiceDocument}.
 */
export function invoiceFromRecord(record = {}) {
  return {
    numero: record.facture,
    reference: record.nom,
    date: record.dateIso || record.date,
    dateEcheance: record.dateEcheance || "",
    statut: record.statut,
    clientName: record.client,
    lignes: record.lignes,
    description: record.description,
    codePromo: record.codePromo,
    rabaisFcfa: record.rabaisFcfa,
    paiement: record.paiement,
  };
}

/**
 * Contenu complet d'une facture, partagé par l'aperçu écran et le PDF.
 * @param {object} params
 * @param {object} params.invoice — voir {@link invoiceFromRecord}
 * @param {object|null} params.client — client normalisé (clientService)
 * @param {object|null} params.entreprise — profil entreprise (entrepriseService)
 * @param {object|null} params.fiscal — configuration fiscale (pays + devise de l'entreprise)
 * @param {object|null} params.exchange — taux « 1 EUR = x » (exchangeRateService)
 */
export function buildInvoiceDocument({
  invoice = {},
  client = null,
  entreprise = null,
  fiscal = null,
  exchange = null,
}) {
  const devise = resolveCompanyCurrency(fiscal);
  const paiement = invoice.paiement || null;
  const issueDate = parseInvoiceDate(invoice.date);
  const dueDate = text(invoice.dateEcheance)
    ? parseInvoiceDate(invoice.dateEcheance)
    : computeDueDate(issueDate, paiement?.conditionDelai);
  const numero = text(invoice.numero) || "Brouillon";
  const emitter = buildEmitter(entreprise, fiscal);
  const clientCurrency = resolveClientCurrency(client);
  const montantTTC = computeInvoiceTotals(invoice.lignes, invoice.rabaisFcfa).montantTTC;
  const conversion = convertCurrency(montantTTC, devise, clientCurrency, exchange);
  const totals = buildTotals(
    invoice.lignes,
    invoice.rabaisFcfa,
    invoice.codePromo,
    devise,
    invoice.statut,
    conversion,
  );

  const publicUrl =
    paiement?.lienPublic ||
    buildInvoicePublicUrl(paiement?.payToken || undefined).lienPublic;

  const details = [
    contact("N° client", client?.id),
    { label: "N° facture", value: numero },
    { label: "Date de facture", value: formatDate(issueDate) },
    { label: "Échéance", value: formatDate(dueDate) },
    contact("Conditions", paiement?.conditionNom),
    { label: `Montant (${devise})`, value: formatMoney(totals.montantTTC, devise) },
    ...buildConversionDetails(devise, clientCurrency, conversion),
    contact(
      "Émise depuis",
      countryDisplayLabel(entreprise?.country || fiscal?.general?.pays) ||
        entreprise?.country ||
        fiscal?.general?.pays,
    ),
  ].filter(Boolean);

  const lines = buildLines(invoice.lignes, devise);

  return {
    logoUrl: entreprise?.logoUrl || null,
    emitter,
    client: buildClient(client, invoice.clientName),
    details,
    lines: lines.length
      ? lines
      : [{ id: "empty", produit: "—", description: "", prix: "—", quantite: "—", taxe: "—", montant: "—" }],
    totals: totals.rows,
    payment: buildPayment(paiement, emitter.name),
    notice: `Merci d'effectuer tout paiement à l'ordre de ${emitter.name} en indiquant la référence de facture (${numero}). Pour toute question concernant cette facture, contactez-nous par téléphone ou par e-mail.`,
    note: text(invoice.description),
    terms: [
      `Conditions de paiement : ${text(paiement?.conditionNom) || "règlement dû avant l'échéance indiquée"}.`,
      ...INVOICE_TERMS,
    ],
    mentions: text(fiscal?.mentions?.facture),
    dgi: buildDgi(numero),
    publicUrl,
    fileName: `facture-${numero.replace(/[^\w-]+/g, "-")}.pdf`,
  };
}
