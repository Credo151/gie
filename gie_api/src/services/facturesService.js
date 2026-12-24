import crypto from "node:crypto";
import { many, one, run, tx } from "../db/client.js";
import { detectCurrency, normalizeCurrency } from "../utils/currency.js";
import { synchroniserFactureQuitus } from "./quitusTiersSync.js";
import { consumeCodePromo, evaluateCodePromo } from "./codesPromoService.js";
import { sendInvoiceReminderEmail } from "./mailService.js";
import { listEntrepots } from "./clientsService.js";

const PAID_STATUS = "Payé";
const DRAFT_STATUS = "Brouillon";
const CANCELLED_STATUS = "Refusée";
const CREDITED_STATUS = "Créditée";
const PARTIAL_STATUS = "Partiellement payée";
const SETTLEMENT_STATUSES = new Set([PAID_STATUS, CREDITED_STATUS, PARTIAL_STATUS]);
const PAY_TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;
const DRAFT_NOM = "Brouillon";

/** Seuls les encaissements « confirmé » entrent dans le solde. */
const ENC_CONFIRMED = "confirmé";
const ENC_SESSION = "en_attente";
const ENC_DECLARED = "déclaré";
const ENC_FAILED = "échoué";
const ENC_REJECTED = "rejeté";
const ENC_CANCELLED = "annulé";
const ENC_DISPUTED = "litige";
const ENC_VALIDATABLE = new Set([ENC_DECLARED, ENC_SESSION]);

const ZERO_DECIMAL_CURRENCIES = new Set(["XOF", "XAF", "GNF", "RWF", "BIF", "DJF", "UGX", "KMF"]);

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function formatAmountFr(n) {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(
    Math.round(n),
  );
}

export function parseAmount(s) {
  if (s == null || s === "") return 0;
  const t = String(s).replace(/\s/g, "").replace(/,/g, ".");
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : 0;
}

export function computeTotals(lignes, rabaisFcfa) {
  let totalHT = 0;
  let montantTVA = 0;
  for (const row of lignes) {
    const ht = parseAmount(row.quantite) * parseAmount(row.prixUnitaire ?? row.prix);
    const tvaPct = parseAmount(row.tva ?? row.taxe);
    totalHT += ht;
    montantTVA += ht * (tvaPct / 100);
  }
  const rabais = Math.max(0, parseAmount(rabaisFcfa));
  const montantTTC = Math.max(0, totalHT + montantTVA - rabais);
  return {
    totalHT: Math.round(totalHT * 100) / 100,
    montantTVA: Math.round(montantTVA * 100) / 100,
    rabaisMontant: Math.round(rabais * 100) / 100,
    montantTTC: Math.round(montantTTC * 100) / 100,
    totalDisplay: `${formatAmountFr(montantTTC)} FCFA`,
  };
}

function todayIso() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function parseFactureIsoDate(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  let y;
  let m;
  let d;
  let match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) {
    [, y, m, d] = match;
  } else {
    match = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (!match) return null;
    [, d, m, y] = match;
  }
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    return null;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function isoToFrLabel(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const [y, m, d] = iso.split("-");
  return `${d}-${m}-${y}`;
}

function extractDelaiDays(delai) {
  return Number(String(delai || "").match(/\d+/)?.[0] || 0);
}

function addDaysIso(iso, days) {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + (Number(days) || 0)));
  return dt.toISOString().slice(0, 10);
}

function daysBetweenIso(fromIso, toIso) {
  const [y1, m1, d1] = fromIso.split("-").map(Number);
  const [y2, m2, d2] = toIso.split("-").map(Number);
  const ms = Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1);
  return Math.max(0, Math.round(ms / 86400000));
}

function mapLigneRow(row) {
  const quantiteNum =
    row.quantite_num != null && (Number(row.quantite_num) !== 0 || !row.quantite)
      ? Number(row.quantite_num)
      : parseAmount(row.quantite);
  const prixUnitaireNum =
    row.prix_unitaire_num != null && (Number(row.prix_unitaire_num) !== 0 || !row.prix_unitaire)
      ? Number(row.prix_unitaire_num)
      : parseAmount(row.prix_unitaire);
  const tvaTaux =
    row.tva_taux != null && row.tva === undefined
      ? Number(row.tva_taux)
      : parseAmount(row.tva ?? row.tva_taux ?? "18");
  const montantHt =
    row.montant_ht != null && Number(row.montant_ht) > 0
      ? Number(row.montant_ht)
      : Math.round(quantiteNum * prixUnitaireNum * 100) / 100;
  return {
    id: row.id,
    nom: row.nom || "",
    quantite: row.quantite || "",
    prixUnitaire: row.prix_unitaire || "",
    tva: row.tva || "18",
    taxId: row.tax_id || "",
    taxNom: row.tax_nom || "",
    produitId: row.produit_id ?? null,
    quantiteNum,
    prixUnitaireNum,
    tvaTaux,
    montantHt,
  };
}

function parsePaiement(raw) {
  if (!raw) return null;
  if (typeof raw === "object") return raw;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function serializePaiement(value) {
  if (!value || typeof value !== "object") return null;
  return JSON.stringify(value);
}

function withStoredToken(paiement, payToken) {
  if (!paiement) return null;
  return payToken ? { ...paiement, payToken } : paiement;
}

function generatePayToken() {
  return `pay-${crypto.randomBytes(18).toString("base64url")}`;
}

/**
 * Le jeton du lien public est attribué par l'API et conservé pour la vie de la facture :
 * le jeton proposé par le client n'est jamais repris tel quel (il pourrait être faible
 * ou appartenir à la facture d'une autre entreprise). Les liens qui le contiennent sont réécrits.
 */
function securePaiement(paiement, currentToken) {
  if (!paiement || typeof paiement !== "object") return { paiement: null, payToken: null };
  const payToken = currentToken || generatePayToken();
  const proposed = String(paiement.payToken || "").trim();
  const secured = { ...paiement, payToken };
  if (PAY_TOKEN_PATTERN.test(proposed) && proposed !== payToken) {
    for (const key of ["lienPaiement", "lienPublic"]) {
      if (typeof secured[key] === "string") {
        secured[key] = secured[key].split(proposed).join(payToken);
      }
    }
  }
  return { paiement: secured, payToken };
}

function mapFactureRow(row, lignes = null) {
  if (!row) return null;
  const paiement = withStoredToken(parsePaiement(row.paiement_json), row.pay_token);
  const dateIso = row.date_iso || parseFactureIsoDate(row.date) || null;
  const dateEcheance =
    row.date_echeance ||
    (dateIso ? addDaysIso(dateIso, extractDelaiDays(paiement?.conditionDelai)) : null);
  const montantHt = Number(row.montant_ht || 0);
  const montantTva = Number(row.montant_tva || 0);
  const rabaisMontant = Number(row.rabais_montant || 0);
  const storedTtc = Number(row.montant_ttc || 0);
  const fallbackTtc = parseAmount(row.total);
  const montantTtc = storedTtc > 0 || fallbackTtc === 0 ? storedTtc : fallbackTtc;

  const base = {
    id: row.id,
    nom: row.nom,
    facture: row.facture,
    client: row.client || "",
    clientId: row.client_id ?? null,
    clientSnapshot: parsePaiement(row.client_snapshot_json),
    entrepotId: row.entrepot_id || null,
    entrepotNom: row.entrepot_nom || "",
    date: row.date || (dateIso ? isoToFrLabel(dateIso) : ""),
    dateIso,
    dateEcheance,
    dateEcheanceAffiche: dateEcheance ? isoToFrLabel(dateEcheance) : "",
    total: row.total || "0 FCFA",
    montantHt,
    montantTva,
    rabaisMontant,
    montantTtc,
    devise: row.devise || detectCurrency(row.total) || null,
    statut: row.statut || "En attente",
    description: row.description || "",
    codePromo: row.code_promo || "",
    rabaisFcfa: row.rabais_fcfa || "",
    abonnementId: row.abonnement_id ?? null,
    relancesCount: Number(row.relances_count || 0),
    derniereRelanceAt: row.derniere_relance_at || null,
    paiement,
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
  if (lignes != null) {
    base.lignes = lignes;
  }
  return base;
}

async function listLignes(db, factureId, companyId) {
  const rows = await db.many(
    `SELECT * FROM facture_lignes
     WHERE facture_id = ? AND company_id = ?
     ORDER BY sort_order ASC, id ASC`,
    [factureId, companyId],
  );
  return rows.map(mapLigneRow);
}

function normalizeLignes(payloadLignes) {
  if (!Array.isArray(payloadLignes)) return [];
  return payloadLignes
    .map((r) => {
      const nom = String(r.nom || "").trim();
      const quantite = String(r.quantite ?? "").trim();
      const prixUnitaire = String(r.prixUnitaire ?? r.prix ?? "").trim();
      const tva = String(r.tva ?? r.taxe ?? "18").trim() || "18";
      const quantiteNum = parseAmount(quantite);
      const prixUnitaireNum = parseAmount(prixUnitaire);
      const tvaTaux = parseAmount(tva);
      const produitId = Number(r.produitId ?? r.produit_id);
      return {
        produitId: Number.isInteger(produitId) && produitId > 0 ? produitId : null,
        nom,
        quantite,
        prixUnitaire,
        tva,
        taxId: String(r.taxId ?? r.tax_id ?? "").trim() || null,
        taxNom: String(r.taxNom ?? r.tax_nom ?? "").trim() || null,
        quantiteNum,
        prixUnitaireNum,
        tvaTaux,
        montantHt: Math.round(quantiteNum * prixUnitaireNum * 100) / 100,
      };
    })
    .filter((r) => r.nom || r.quantite || r.prixUnitaire);
}

/** Produits du catalogue de l'entreprise parmi ceux cités : un id étranger est ignoré. */
async function ownedProduitIds(db, companyId, lignes) {
  const ids = [...new Set(lignes.map((l) => l.produitId).filter(Boolean))];
  if (!ids.length) return new Set();
  const rows = await db.many(
    `SELECT id FROM produits
     WHERE company_id = ? AND deleted_at IS NULL AND id IN (${ids.map(() => "?").join(", ")})`,
    [companyId, ...ids],
  );
  return new Set(rows.map((row) => Number(row.id)));
}

async function replaceLignes(db, factureId, companyId, lignes) {
  await db.run(`DELETE FROM facture_lignes WHERE facture_id = ? AND company_id = ?`, [
    factureId,
    companyId,
  ]);

  const produits = await ownedProduitIds(db, companyId, lignes);
  for (const [index, ligne] of lignes.entries()) {
    await db.run(
      `INSERT INTO facture_lignes (
        facture_id, company_id, produit_id, nom, quantite, prix_unitaire, tva,
        quantite_num, prix_unitaire_num, tva_taux, montant_ht, tax_id, tax_nom, sort_order
      ) VALUES (
        @factureId, @companyId, @produitId, @nom, @quantite, @prixUnitaire, @tva,
        @quantiteNum, @prixUnitaireNum, @tvaTaux, @montantHt, @taxId, @taxNom, @sortOrder
      )`,
      {
        factureId,
        companyId,
        produitId: produits.has(ligne.produitId) ? ligne.produitId : null,
        nom: ligne.nom,
        quantite: ligne.quantite,
        prixUnitaire: ligne.prixUnitaire,
        tva: ligne.tva,
        quantiteNum: ligne.quantiteNum ?? parseAmount(ligne.quantite),
        prixUnitaireNum: ligne.prixUnitaireNum ?? parseAmount(ligne.prixUnitaire),
        tvaTaux: ligne.tvaTaux ?? parseAmount(ligne.tva),
        montantHt:
          ligne.montantHt ??
          Math.round(parseAmount(ligne.quantite) * parseAmount(ligne.prixUnitaire) * 100) / 100,
        taxId: ligne.taxId || null,
        taxNom: ligne.taxNom || null,
        sortOrder: index,
      },
    );
  }
}

/**
 * Les numéros de factures supprimées comptent aussi : un numéro émis n'est jamais réattribué.
 * Appelée dans `tx` (transactions sérialisées), donc sans risque de doublon concurrent.
 */
async function nextFactureNumero(db, companyId) {
  const rows = await db.many(`SELECT facture FROM factures WHERE company_id = ?`, [companyId]);

  let max = 1000;
  for (const row of rows) {
    const value = String(row.facture || "").trim();
    if (/^\d+$/.test(value)) max = Math.max(max, Number(value));
  }
  return String(max + 1);
}

async function assertNumeroLibre(db, companyId, numero) {
  const dup = await db.one(
    `SELECT id FROM factures WHERE company_id = ? AND facture = ?`,
    [companyId, numero],
  );
  if (dup) throw httpError(409, `Le numéro de facture ${numero} est déjà utilisé.`);
}

function currencyDecimals(devise) {
  return ZERO_DECIMAL_CURRENCIES.has(devise || "XOF") ? 0 : 2;
}

function roundTo(n, decimals) {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

/** Libellé du total : celui proposé s'il correspond au calcul, sinon celui du serveur. */
function totalLabel(montantTTC, proposed, devise) {
  const decimals = currencyDecimals(devise);
  const label = String(proposed ?? "").trim();
  if (label && roundTo(parseAmount(label), decimals) === roundTo(montantTTC, decimals)) {
    return label;
  }
  const amount = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: decimals }).format(
    roundTo(montantTTC, decimals),
  );
  return `${amount} ${!devise || devise === "XOF" ? "FCFA" : devise}`;
}

function resolveDates(payload, existing, paiement) {
  const rawDate = payload.dateIso ?? payload.date;
  let dateIso = existing.dateIso || parseFactureIsoDate(existing.date) || null;
  if (rawDate !== undefined) {
    const trimmed = String(rawDate ?? "").trim();
    if (trimmed) {
      const parsed = parseFactureIsoDate(trimmed);
      if (!parsed) throw httpError(400, "Date de facture invalide (attendu : AAAA-MM-JJ ou JJ-MM-AAAA).");
      dateIso = parsed;
    } else if (!dateIso) {
      dateIso = todayIso();
    }
  } else if (!dateIso) {
    dateIso = todayIso();
  }

  let dateEcheance = existing.dateEcheance || null;
  if (payload.dateEcheance !== undefined) {
    const trimmed = String(payload.dateEcheance ?? "").trim();
    if (trimmed) {
      const parsed = parseFactureIsoDate(trimmed);
      if (!parsed) throw httpError(400, "Date d'échéance invalide (attendu : AAAA-MM-JJ ou JJ-MM-AAAA).");
      if (parsed < dateIso) {
        throw httpError(400, "La date d'échéance ne peut pas précéder la date de facture.");
      }
      dateEcheance = parsed;
    } else {
      dateEcheance = addDaysIso(dateIso, extractDelaiDays(paiement?.conditionDelai));
    }
  } else if (!dateEcheance || payload.paiement !== undefined || dateEcheance < dateIso) {
    dateEcheance = addDaysIso(dateIso, extractDelaiDays(paiement?.conditionDelai));
  }

  return {
    dateIso,
    date: isoToFrLabel(dateIso),
    dateEcheance,
  };
}

function normalizePayload(payload = {}, existing = {}) {
  const lignes = normalizeLignes(
    payload.lignes ?? payload.rows ?? existing.lignes,
  );
  const rabaisFcfa = String(
    payload.rabaisFcfa ?? payload.rabais ?? existing.rabaisFcfa ?? "",
  ).trim();
  const devise =
    normalizeCurrency(payload.devise) ||
    (payload.total != null ? detectCurrency(payload.total) : "") ||
    normalizeCurrency(existing.devise) ||
    detectCurrency(existing.total) ||
    null;
  const amountsTouched =
    !existing.total ||
    payload.lignes != null ||
    payload.rows != null ||
    payload.rabaisFcfa != null ||
    payload.rabais != null;
  const computed = computeTotals(lignes, rabaisFcfa);
  const hasLines = lignes.length > 0;
  const fallbackTtc = Math.max(0, roundTo(parseAmount(payload.total ?? existing.total), 2));
  const montantHt = amountsTouched
    ? (hasLines ? computed.totalHT : fallbackTtc)
    : Number(existing.montantHt ?? 0);
  const montantTva = amountsTouched
    ? (hasLines ? computed.montantTVA : 0)
    : Number(existing.montantTva ?? 0);
  const rabaisMontant = amountsTouched
    ? computed.rabaisMontant
    : Number(existing.rabaisMontant ?? 0);
  const montantTtc = amountsTouched
    ? (hasLines ? computed.montantTTC : fallbackTtc)
    : Number(existing.montantTtc ?? fallbackTtc);
  const total = amountsTouched
    ? totalLabel(montantTtc, hasLines ? payload.total : (payload.total ?? existing.total), devise)
    : existing.total;

  const paiement =
    payload.paiement !== undefined
      ? payload.paiement
      : existing.paiement ?? null;
  const dates = resolveDates(payload, existing, paiement);

  return {
    nom: String(payload.nom ?? existing.nom ?? "").trim(),
    facture: String(payload.facture ?? existing.facture ?? "").trim(),
    client: String(
      payload.client ?? payload.clientName ?? existing.client ?? "",
    ).trim(),
    clientId:
      payload.clientId != null
        ? Number(payload.clientId)
        : existing.clientId ?? null,
    entrepotId:
      payload.entrepotId !== undefined
        ? String(payload.entrepotId ?? "").trim() || null
        : existing.entrepotId ?? undefined,
    date: dates.date,
    dateIso: dates.dateIso,
    dateEcheance: dates.dateEcheance,
    total,
    montantHt,
    montantTva,
    rabaisMontant,
    montantTtc,
    devise,
    statut: settlementStatut(
      String(payload.statut ?? existing.statut ?? "En attente").trim(),
      existing.statut,
    ),
    description: String(
      payload.description ?? existing.description ?? "",
    ).trim(),
    codePromo: String(
      payload.codePromo ?? existing.codePromo ?? "",
    ).trim(),
    rabaisFcfa,
    abonnementId:
      payload.abonnementId != null
        ? Number(payload.abonnementId)
        : existing.abonnementId ?? null,
    lignes,
    paiement,
  };
}

const sharedClient = { many, one, run };

/** Un PATCH ne peut pas solder une facture : seuls un encaissement ou un avoir le font. */
function settlementStatut(requested, existing) {
  if (!SETTLEMENT_STATUSES.has(requested)) return requested;
  return existing || "En attente";
}

function sameLignes(a, b) {
  if (a.length !== b.length) return false;
  return a.every((row, i) => {
    const other = b[i];
    return (
      String(row.nom || "").trim() === String(other.nom || "").trim() &&
      parseAmount(row.quantite) === parseAmount(other.quantite) &&
      parseAmount(row.prixUnitaire) === parseAmount(other.prixUnitaire) &&
      parseAmount(row.tva) === parseAmount(other.tva)
    );
  });
}

/**
 * Une facture émise ne se corrige que par une note de crédit : seuls le statut
 * et les instructions de paiement restent modifiables.
 */
function assertEditableAfterIssue(existing, payload) {
  const text = (v) => String(v ?? "").trim();
  const changed = [];
  if (payload.facture !== undefined && text(payload.facture) !== text(existing.facture)) {
    changed.push("numéro");
  }
  for (const key of ["nom", "description", "codePromo"]) {
    if (payload[key] !== undefined && text(payload[key]) !== text(existing[key])) changed.push(key);
  }
  const rawDate = payload.dateIso ?? payload.date;
  if (rawDate !== undefined && text(rawDate)) {
    const parsedDate = parseFactureIsoDate(rawDate);
    if (!parsedDate || parsedDate !== (existing.dateIso || parseFactureIsoDate(existing.date))) {
      changed.push("date");
    }
  }
  if (payload.dateEcheance !== undefined && text(payload.dateEcheance)) {
    const parsedEch = parseFactureIsoDate(payload.dateEcheance);
    if (!parsedEch || parsedEch !== existing.dateEcheance) {
      changed.push("échéance");
    }
  }
  const client = payload.client ?? payload.clientName;
  if (client !== undefined && text(client) !== text(existing.client)) changed.push("client");
  if (payload.entrepotId !== undefined && text(payload.entrepotId) !== text(existing.entrepotId)) {
    changed.push("entrepôt");
  }
  const rabais = payload.rabaisFcfa ?? payload.rabais;
  if (rabais !== undefined && parseAmount(rabais) !== parseAmount(existing.rabaisFcfa)) {
    changed.push("rabais");
  }
  const lignes = payload.lignes ?? payload.rows;
  if (lignes !== undefined && !sameLignes(normalizeLignes(lignes), existing.lignes || [])) {
    changed.push("lignes");
  }
  const devise = normalizeCurrency(payload.devise);
  if (devise && devise !== normalizeCurrency(existing.devise)) changed.push("devise");
  if (changed.length) {
    throw httpError(
      409,
      `Facture émise : ${changed.join(", ")} non modifiable. Émettez une note de crédit pour la corriger.`,
    );
  }

  const statut = payload.statut !== undefined ? text(payload.statut) : "";
  if (statut === DRAFT_STATUS) {
    throw httpError(409, "Une facture émise ne repasse pas en brouillon.");
  }
  if (statut === CANCELLED_STATUS && existing.totalEncaisse > 0.009) {
    throw httpError(409, "Cette facture a déjà été encaissée. Émettez une note de crédit.");
  }
}

function moneyLabel(amount, devise) {
  return `${formatAmountFr(amount)} ${devise || "XOF"}`;
}

function applyBalance(facture, avoir, encaisse) {
  const storedTtc = Number(facture.montantTtc);
  const parsedTotal = parseAmount(facture.total);
  const total = Number.isFinite(storedTtc) && (storedTtc > 0 || parsedTotal === 0) ? storedTtc : parsedTotal;
  const credit = Number(avoir) || 0;
  const paid = Number(encaisse) || 0;
  const solde = Math.max(0, Math.round((total - credit - paid) * 100) / 100);
  const devise = facture.devise || detectCurrency(facture.total) || "XOF";
  let statut = facture.statut || "En attente";
  if (statut !== DRAFT_STATUS && statut !== CANCELLED_STATUS) {
    if (solde <= 0.009 && credit > 0.009 && paid <= 0.009) statut = CREDITED_STATUS;
    else if (solde <= 0.009 && paid > 0.009) statut = PAID_STATUS;
    else if (paid > 0.009) statut = PARTIAL_STATUS;
    else if (SETTLEMENT_STATUSES.has(facture.statut)) statut = "En attente";
  }
  const today = todayIso();
  const ech = facture.dateEcheance || facture.dateIso || null;
  const enRetard = Boolean(
    statut !== DRAFT_STATUS &&
      statut !== CANCELLED_STATUS &&
      solde > 0.009 &&
      ech &&
      ech < today,
  );
  const joursRetard = enRetard ? daysBetweenIso(ech, today) : 0;
  return {
    ...facture,
    statut,
    devise,
    montantDu: total,
    totalAvoir: credit,
    totalEncaisse: paid,
    solde,
    soldeAffiche: moneyLabel(solde, devise),
    enRetard,
    joursRetard,
  };
}

async function sumsFor(db, companyId, factureId) {
  const credit = await db.one(
    `SELECT COALESCE(SUM(montant_ttc), 0) AS total
     FROM notes_credit
     WHERE company_id = ? AND facture_id = ? AND deleted_at IS NULL AND statut = 'Émise'`,
    [companyId, factureId],
  );
  const paid = await db.one(
    `SELECT COALESCE(SUM(montant), 0) AS total
     FROM encaissements
     WHERE company_id = ? AND facture_id = ? AND statut = 'confirmé'`,
    [companyId, factureId],
  );
  return {
    avoir: Number(credit?.total || 0),
    encaisse: Number(paid?.total || 0),
  };
}

async function withBalance(db, companyId, facture) {
  if (!facture) return null;
  const sums = await sumsFor(db, companyId, facture.id);
  return applyBalance(facture, sums.avoir, sums.encaisse);
}

export async function listFactures(companyId, filters = {}) {
  const where = ["company_id = ?", "deleted_at IS NULL"];
  const params = [companyId];
  const duIso = filters.du ? parseFactureIsoDate(filters.du) : null;
  const auIso = filters.au ? parseFactureIsoDate(filters.au) : null;
  if (duIso) {
    where.push("date_iso >= ?");
    params.push(duIso);
  }
  if (auIso) {
    where.push("date_iso <= ?");
    params.push(auIso);
  }
  const rows = await many(
    `SELECT * FROM factures
     WHERE ${where.join(" AND ")}
     ORDER BY COALESCE(date_iso, '') DESC, id DESC`,
    params,
  );
  const credits = await many(
    `SELECT facture_id AS "factureId", COALESCE(SUM(montant_ttc), 0) AS total
     FROM notes_credit
     WHERE company_id = ? AND deleted_at IS NULL AND statut = 'Émise'
     GROUP BY facture_id`,
    [companyId],
  );
  const payments = await many(
    `SELECT facture_id AS "factureId", COALESCE(SUM(montant), 0) AS total
     FROM encaissements
     WHERE company_id = ? AND statut = 'confirmé'
     GROUP BY facture_id`,
    [companyId],
  );
  const declared = await many(
    `SELECT facture_id AS "factureId", COUNT(*) AS total
     FROM encaissements
     WHERE company_id = ? AND statut = ?
     GROUP BY facture_id`,
    [companyId, ENC_DECLARED],
  );
  const creditMap = new Map(credits.map((row) => [Number(row.factureId), Number(row.total || 0)]));
  const payMap = new Map(payments.map((row) => [Number(row.factureId), Number(row.total || 0)]));
  const declaredMap = new Map(declared.map((row) => [Number(row.factureId), Number(row.total || 0)]));
  let list = rows.map((row) => {
    const facture = mapFactureRow(row);
    return {
      ...applyBalance(facture, creditMap.get(facture.id) || 0, payMap.get(facture.id) || 0),
      paiementsDeclares: declaredMap.get(facture.id) || 0,
    };
  });
  const statutFilter = String(filters.statut || "").trim();
  if (statutFilter) {
    list = list.filter((item) => item.statut === statutFilter);
  }
  if (filters.enRetard === "1" || filters.enRetard === "true" || filters.enRetard === true) {
    list = list.filter((item) => item.enRetard);
  }
  return list;
}

export async function getFactureById(id, companyId, db = sharedClient) {
  const row = await db.one(
    `SELECT * FROM factures
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [Number(id), companyId],
  );
  if (!row) return null;
  const lignes = await listLignes(db, row.id, companyId);
  return withBalance(db, companyId, mapFactureRow(row, lignes));
}

/** Recalcule le statut à partir des avoirs émis et des encaissements confirmés. */
export async function settleFacture(factureId, companyId, db = sharedClient) {
  const row = await db.one(
    `SELECT * FROM factures
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [Number(factureId), companyId],
  );
  if (!row) return null;
  const current = mapFactureRow(row);
  const sums = await sumsFor(db, companyId, current.id);
  const next = applyBalance(current, sums.avoir, sums.encaisse);
  if (next.statut !== (row.statut || "En attente")) {
    await db.run(
      `UPDATE factures
       SET statut = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND company_id = ?`,
      [next.statut, current.id, companyId],
    );
  }
  const lignes = await listLignes(db, current.id, companyId);
  return { ...next, lignes };
}

/**
 * Fige sur la facture les coordonnées du client et l'entrepôt : modifier la fiche
 * client ensuite ne change plus une facture émise. Sans entrepôt choisi, celui du client.
 */
async function applyClientSnapshot(db, companyId, fields) {
  const client = Number.isFinite(fields.clientId)
    ? await db.one(
        `SELECT nom, adresse, telephone, email, entrepot_id FROM clients
         WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
        [fields.clientId, companyId],
      )
    : null;
  fields.clientSnapshot = {
    nom: client?.nom || fields.client || "",
    adresse: client?.adresse || "",
    telephone: client?.telephone || "",
    email: client?.email || "",
  };
  if (fields.entrepotId === undefined) fields.entrepotId = client?.entrepot_id || null;
  fields.entrepotNom = fields.entrepotId
    ? (await listEntrepots(companyId, db)).find((e) => e.id === String(fields.entrepotId))
        ?.label || fields.entrepotId
    : null;
}

async function applyPromoIfPresent(db, companyId, fields, { consume = false } = {}) {
  if (!fields.codePromo) return;
  const baseBrut =
    fields.lignes.length > 0
      ? roundTo(fields.montantHt + fields.montantTva, 2)
      : Math.max(0, roundTo(fields.montantTtc + fields.rabaisMontant, 2));
  const promoEval = await evaluateCodePromo(companyId, fields.codePromo, {
    baseBrut,
    asOfIso: fields.dateIso || todayIso(),
    checkMinAchat: fields.statut !== DRAFT_STATUS,
    db,
  });
  if (!promoEval) return;
  fields.codePromo = promoEval.code;
  fields.rabaisMontant = promoEval.rabaisMontant;
  fields.rabaisFcfa = String(promoEval.rabaisMontant);
  fields.montantTtc = Math.max(0, roundTo(baseBrut - promoEval.rabaisMontant, 2));
  fields.total = totalLabel(fields.montantTtc, null, fields.devise);
  if (consume) {
    await consumeCodePromo(db, companyId, promoEval.promo.id);
  }
}

export async function createFacture(companyId, payload) {
  const fields = normalizePayload(payload);

  if (!fields.client && !fields.lignes.length) {
    throw httpError(400, "Client ou lignes de facture requis");
  }

  const { paiement, payToken } = securePaiement(fields.paiement, null);

  const created = await tx(async (db) => {
    await applyClientSnapshot(db, companyId, fields);
    await applyPromoIfPresent(db, companyId, fields, {
      consume: fields.statut !== DRAFT_STATUS && fields.statut !== CANCELLED_STATUS,
    });

    let facture = fields.facture;
    if (facture) await assertNumeroLibre(db, companyId, facture);
    else if (fields.statut !== DRAFT_STATUS) facture = await nextFactureNumero(db, companyId);
    const nom = fields.nom || (facture ? `Facture${facture}` : DRAFT_NOM);

    const { id } = await db.run(
      `INSERT INTO factures (
        company_id, nom, facture, client, client_id, client_snapshot_json, entrepot_id, entrepot_nom,
        date, date_iso, date_echeance,
        total, montant_ht, montant_tva, rabais_montant, montant_ttc,
        devise, statut, description, code_promo, rabais_fcfa, abonnement_id, paiement_json, pay_token
      ) VALUES (
        @companyId, @nom, @facture, @client, @clientId, @clientSnapshotJson, @entrepotId, @entrepotNom,
        @date, @dateIso, @dateEcheance,
        @total, @montantHt, @montantTva, @rabaisMontant, @montantTtc,
        @devise, @statut, @description, @codePromo, @rabaisFcfa, @abonnementId, @paiementJson, @payToken
      )`,
      {
        companyId,
        nom,
        facture,
        client: fields.client,
        clientId: Number.isFinite(fields.clientId) ? fields.clientId : null,
        clientSnapshotJson: JSON.stringify(fields.clientSnapshot),
        entrepotId: fields.entrepotId,
        entrepotNom: fields.entrepotNom,
        date: fields.date,
        dateIso: fields.dateIso,
        dateEcheance: fields.dateEcheance,
        total: fields.total,
        montantHt: fields.montantHt,
        montantTva: fields.montantTva,
        rabaisMontant: fields.rabaisMontant,
        montantTtc: fields.montantTtc,
        devise: fields.devise,
        statut: fields.statut || "En attente",
        description: fields.description || null,
        codePromo: fields.codePromo || null,
        rabaisFcfa: fields.rabaisFcfa || null,
        abonnementId: Number.isFinite(fields.abonnementId) ? fields.abonnementId : null,
        paiementJson: serializePaiement(paiement),
        payToken,
      },
    );

    await replaceLignes(db, id, companyId, fields.lignes);
    return getFactureById(id, companyId, db);
  });

  if (created && created.statut !== DRAFT_STATUS && created.statut !== CANCELLED_STATUS) {
    await synchroniserFactureQuitus(companyId, created);
  }
  return created;
}

export async function updateFacture(id, companyId, payload) {
  const factureId = Number(id);
  const existing = await getFactureById(factureId, companyId);
  if (!existing) throw httpError(404, "Facture introuvable");
  const wasDraft = existing.statut === DRAFT_STATUS;
  if (!wasDraft) assertEditableAfterIssue(existing, payload);

  const fields = normalizePayload(payload, existing);
  if (!fields.nom) fields.nom = existing.nom;
  fields.facture = existing.facture;

  const updated = await tx(async (db) => {
    if (wasDraft) {
      await applyClientSnapshot(db, companyId, fields);
    } else {
      fields.clientSnapshot = existing.clientSnapshot;
      fields.entrepotId = existing.entrepotId;
      fields.entrepotNom = existing.entrepotNom || null;
    }
    if (wasDraft && fields.codePromo) {
      await applyPromoIfPresent(db, companyId, fields, {
        consume: fields.statut !== DRAFT_STATUS && fields.statut !== CANCELLED_STATUS,
      });
    }
    if (wasDraft && fields.statut !== DRAFT_STATUS && !fields.facture) {
      fields.facture = await nextFactureNumero(db, companyId);
      if (fields.nom === DRAFT_NOM) fields.nom = `Facture${fields.facture}`;
    }
    const current = await db.one("SELECT pay_token FROM factures WHERE id = ?", [factureId]);
    const { paiement, payToken } = securePaiement(fields.paiement, current?.pay_token || null);
    await db.run(
      `UPDATE factures SET
        nom = @nom,
        facture = @facture,
        client = @client,
        client_id = @clientId,
        client_snapshot_json = @clientSnapshotJson,
        entrepot_id = @entrepotId,
        entrepot_nom = @entrepotNom,
        date = @date,
        date_iso = @dateIso,
        date_echeance = @dateEcheance,
        total = @total,
        montant_ht = @montantHt,
        montant_tva = @montantTva,
        rabais_montant = @rabaisMontant,
        montant_ttc = @montantTtc,
        devise = @devise,
        statut = @statut,
        description = @description,
        code_promo = @codePromo,
        rabais_fcfa = @rabaisFcfa,
        paiement_json = @paiementJson,
        pay_token = @payToken,
        updated_at = CURRENT_TIMESTAMP
       WHERE id = @id AND company_id = @companyId AND deleted_at IS NULL`,
      {
        id: factureId,
        companyId,
        nom: fields.nom,
        facture: fields.facture,
        client: fields.client,
        clientId: Number.isFinite(fields.clientId) ? fields.clientId : null,
        clientSnapshotJson: fields.clientSnapshot ? JSON.stringify(fields.clientSnapshot) : null,
        entrepotId: fields.entrepotId ?? null,
        entrepotNom: fields.entrepotNom ?? null,
        date: fields.date,
        dateIso: fields.dateIso,
        dateEcheance: fields.dateEcheance,
        total: fields.total,
        montantHt: fields.montantHt,
        montantTva: fields.montantTva,
        rabaisMontant: fields.rabaisMontant,
        montantTtc: fields.montantTtc,
        devise: fields.devise,
        statut: fields.statut,
        description: fields.description || null,
        codePromo: fields.codePromo || null,
        rabaisFcfa: fields.rabaisFcfa || null,
        paiementJson: serializePaiement(paiement),
        payToken,
      },
    );

    if (payload.lignes != null || payload.rows != null) {
      await replaceLignes(db, factureId, companyId, fields.lignes);
    }
    return getFactureById(factureId, companyId, db);
  });

  if (updated && updated.statut !== DRAFT_STATUS && updated.statut !== CANCELLED_STATUS) {
    await synchroniserFactureQuitus(companyId, updated);
  }
  return updated;
}

export async function deleteFacture(id, companyId) {
  const factureId = Number(id);
  const existing = await getFactureById(factureId, companyId);
  if (!existing) throw httpError(404, "Facture introuvable");
  if (existing.statut !== DRAFT_STATUS) {
    throw httpError(
      409,
      "Une facture émise ne se supprime pas : annulez-la ou émettez une note de crédit.",
    );
  }

  await run(
    `UPDATE factures
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [factureId, companyId],
  );

  return { id: factureId, deleted: true };
}

/** Brouillons exclus : une facture non émise n'a pas de lien de paiement valide. */
async function findFactureRowByPayToken(token) {
  const tokenStr = String(token || "").trim();
  if (!PAY_TOKEN_PATTERN.test(tokenStr)) return null;
  return one(
    `SELECT * FROM factures
     WHERE pay_token = ? AND deleted_at IS NULL AND statut != ?`,
    [tokenStr, DRAFT_STATUS],
  );
}

function isHostedPaiement(paiement) {
  if (!paiement || typeof paiement !== "object") return false;
  if (paiement.passerelleType === "Hébergée") return true;
  const lien = String(paiement.lienPaiement || "");
  const pub = String(paiement.lienPublic || "");
  return Boolean(lien && pub && lien !== pub && /^https?:\/\//i.test(lien));
}

async function assertUniqueReference(db, companyId, factureId, reference) {
  const dup = await db.one(
    `SELECT id FROM encaissements
     WHERE company_id = ? AND facture_id = ? AND reference = ? AND statut IN (?, ?)`,
    [companyId, factureId, reference, ENC_CONFIRMED, ENC_DECLARED],
  );
  if (dup) throw httpError(409, "Cette référence est déjà enregistrée pour cette facture.");
}

function mapEncaissementRow(row) {
  return {
    id: row.id,
    montant: Number(row.montant || 0),
    devise: row.devise || null,
    mode: row.mode || "",
    reference: row.reference || "",
    statut: row.statut || "",
    provider: row.provider || "",
    createdAt: row.created_at || null,
  };
}

async function insertEncaissement(db, fields) {
  const { id } = await db.run(
    `INSERT INTO encaissements (
      company_id, facture_id, montant, devise, mode, reference, statut, provider
    ) VALUES (
      @companyId, @factureId, @montant, @devise, @mode, @reference, @statut, @provider
    )`,
    fields,
  );
  return id;
}

export async function getFactureByPayToken(token) {
  const row = await findFactureRowByPayToken(token);
  if (!row) return null;
  const facture = mapFactureRow(row, await listLignes(sharedClient, row.id, row.company_id));
  return withBalance(sharedClient, row.company_id, facture);
}

/**
 * Enregistre un règlement. Le statut de la facture suit le solde, il ne se coche pas.
 */
export async function createEncaissement(companyId, factureId, payload = {}) {
  const existing = await getFactureById(factureId, companyId);
  if (!existing) throw httpError(404, "Facture introuvable");
  if (existing.statut === DRAFT_STATUS) {
    throw httpError(400, "Un brouillon ne s'encaisse pas. Émettez la facture d'abord.");
  }
  if (existing.statut === CANCELLED_STATUS) {
    throw httpError(400, "Cette facture est annulée.");
  }
  const reference = String(payload.reference || "").trim();
  if (reference.length < 4) {
    throw httpError(400, "Indiquez une référence de paiement (4 caractères minimum).");
  }
  const montant = Math.round(parseAmount(payload.montant) * 100) / 100;
  if (montant <= 0) throw httpError(400, "Le montant encaissé doit être supérieur à zéro.");
  if (montant > existing.solde + 0.01) {
    throw httpError(400, `Le montant dépasse le solde restant (${existing.soldeAffiche}).`);
  }
  const mode = String(payload.mode || "Virement").trim() || "Virement";

  return tx(async (db) => {
    await assertUniqueReference(db, companyId, existing.id, reference);
    await insertEncaissement(db, {
      companyId,
      factureId: existing.id,
      montant,
      devise: existing.devise || null,
      mode,
      reference,
      statut: "confirmé",
      provider: payload.provider || "caisse",
    });
    const facture = await settleFacture(existing.id, companyId, db);
    return {
      facture,
      encaissement: { montant, mode, reference, statut: "confirmé" },
    };
  });
}

export async function openHostedPaymentSession(token) {
  const row = await findFactureRowByPayToken(token);
  if (!row) throw httpError(404, "Lien de paiement introuvable");
  const facture = await getFactureByPayToken(token);
  if (facture.statut === CANCELLED_STATUS) throw httpError(400, "Cette facture est annulée.");
  if (!isHostedPaiement(facture?.paiement)) {
    throw httpError(400, "Cette facture n'est pas reliée à une passerelle hébergée.");
  }
  if (facture.solde <= 0.009) throw httpError(400, "Cette facture est déjà soldée.");
  const retour = String(facture.paiement.lienPublic || "").trim();
  const checkout = String(facture.paiement.lienPaiement || "").trim();
  if (!retour || !checkout) throw httpError(400, "Le lien de paiement est incomplet.");

  const sessionId = `ses-${crypto.randomBytes(12).toString("base64url")}`;
  await run(
    `UPDATE encaissements SET statut = 'annulé'
     WHERE company_id = ? AND facture_id = ? AND statut = 'en_attente'`,
    [row.company_id, row.id],
  );
  await insertEncaissement(sharedClient, {
    companyId: row.company_id,
    factureId: row.id,
    montant: facture.solde,
    devise: facture.devise || null,
    mode: facture.paiement.passerelleNom || "Passerelle",
    reference: sessionId,
    statut: "en_attente",
    provider: facture.paiement.passerelleNom || "passerelle",
  });

  const url = new URL(checkout);
  url.searchParams.set("amount", String(facture.solde));
  url.searchParams.set("currency", facture.devise || "XOF");
  url.searchParams.set("ref", String(facture.facture || facture.id));
  url.searchParams.set("session", sessionId);
  const back = new URL(retour);
  back.searchParams.set("session", sessionId);
  url.searchParams.set("return", back.toString());

  return {
    sessionId,
    checkoutUrl: url.toString(),
    montant: facture.solde,
    devise: facture.devise,
    soldeAffiche: facture.soldeAffiche,
  };
}

/**
 * Vue publique d'un lien de paiement. `sessionId` (retour de passerelle) ne fait que lire
 * l'état de la session : seul le webhook signé ou l'entreprise confirme un paiement.
 */
export async function getPaiementPublicState(token, sessionId = "") {
  const row = await findFactureRowByPayToken(token);
  if (!row) return null;
  const facture = await getFactureByPayToken(token);
  const declared = await one(
    `SELECT COUNT(*) AS total FROM encaissements
     WHERE company_id = ? AND facture_id = ? AND statut = ?`,
    [row.company_id, row.id, ENC_DECLARED],
  );
  let sessionStatut = null;
  if (sessionId) {
    const session = await one(
      `SELECT statut FROM encaissements
       WHERE company_id = ? AND facture_id = ? AND reference = ?`,
      [row.company_id, row.id, String(sessionId)],
    );
    sessionStatut = session?.statut || null;
  }
  return { facture, enVerification: Number(declared?.total || 0) > 0, sessionStatut };
}

/**
 * Le payeur déclare un règlement hors passerelle (virement, Mobile Money…) :
 * il reste « déclaré » jusqu'à validation par l'entreprise et ne touche pas au solde.
 */
export async function declarePaiementByToken(token, { reference = "" } = {}) {
  const row = await findFactureRowByPayToken(token);
  if (!row) throw httpError(404, "Lien de paiement introuvable");
  const facture = await getFactureByPayToken(token);
  if (facture.statut === CANCELLED_STATUS) throw httpError(400, "Cette facture est annulée.");
  if (isHostedPaiement(facture.paiement)) {
    throw httpError(400, "Ce paiement se fait sur la passerelle. Ouvrez le lien de paiement.");
  }
  if (facture.solde <= 0.009) return;
  const ref = String(reference || "").trim();
  if (ref.length < 4) {
    throw httpError(400, "Indiquez une référence de paiement (4 caractères minimum).");
  }

  await tx(async (db) => {
    const pending = await db.one(
      `SELECT id FROM encaissements WHERE company_id = ? AND facture_id = ? AND statut = ?`,
      [row.company_id, row.id, ENC_DECLARED],
    );
    if (pending) {
      throw httpError(409, "Un paiement est déjà en cours de vérification pour cette facture.");
    }
    await assertUniqueReference(db, row.company_id, row.id, ref);
    await insertEncaissement(db, {
      companyId: row.company_id,
      factureId: row.id,
      montant: facture.solde,
      devise: facture.devise || null,
      mode: facture.paiement?.modeNom || facture.paiement?.passerelleNom || "Paiement en ligne",
      reference: ref,
      statut: ENC_DECLARED,
      provider: "lien_public",
    });
  });
}

const WEBHOOK_SUCCESS = new Set(["success", "succeeded", "paid", "completed", "confirmed"]);
const WEBHOOK_FAILURE = new Set(["failed", "cancelled", "canceled", "error", "expired"]);

/**
 * Événement de passerelle déjà authentifié (signature vérifiée par la route).
 * Idempotent : un événement rejoué sur une session confirmée ne change rien.
 * Un paiement reçu sur une session remplacée (« annulé ») reste valable.
 */
export async function applyPaymentWebhook({ session, status, amount, currency } = {}) {
  const sessionId = String(session || "").trim();
  if (!sessionId) throw httpError(400, "Session manquante.");
  const state = String(status || "").trim().toLowerCase();

  return tx(async (db) => {
    const enc = await db.one(
      `SELECT * FROM encaissements WHERE reference = ? ORDER BY id DESC LIMIT 1`,
      [sessionId],
    );
    if (!enc) throw httpError(404, "Session de paiement introuvable.");
    if (enc.statut === ENC_CONFIRMED) return { statut: ENC_CONFIRMED };

    const mark = async (statut) => {
      await db.run(`UPDATE encaissements SET statut = ? WHERE id = ?`, [statut, enc.id]);
      return { statut };
    };

    if (WEBHOOK_FAILURE.has(state)) {
      return enc.statut === ENC_SESSION ? mark(ENC_FAILED) : { statut: enc.statut };
    }
    if (!WEBHOOK_SUCCESS.has(state)) throw httpError(400, "Statut de paiement inconnu.");
    if (![ENC_SESSION, ENC_CANCELLED, ENC_FAILED].includes(enc.statut)) {
      return { statut: enc.statut };
    }

    const devise = normalizeCurrency(currency);
    if (devise && enc.devise && devise !== normalizeCurrency(enc.devise)) return mark(ENC_DISPUTED);
    const recu = amount != null && amount !== "" ? roundTo(parseAmount(amount), 2) : Number(enc.montant);
    if (!(recu > 0)) return mark(ENC_DISPUTED);

    const facture = await getFactureById(enc.facture_id, enc.company_id, db);
    if (!facture || recu > facture.solde + 0.01) return mark(ENC_DISPUTED);

    await db.run(`UPDATE encaissements SET statut = ?, montant = ? WHERE id = ?`, [
      ENC_CONFIRMED,
      recu,
      enc.id,
    ]);
    await settleFacture(enc.facture_id, enc.company_id, db);
    return { statut: ENC_CONFIRMED };
  });
}

export async function listEncaissements(companyId, factureId) {
  const facture = await getFactureById(factureId, companyId);
  if (!facture) throw httpError(404, "Facture introuvable");
  const rows = await many(
    `SELECT * FROM encaissements WHERE company_id = ? AND facture_id = ? ORDER BY id DESC`,
    [companyId, facture.id],
  );
  return rows.map(mapEncaissementRow);
}

/** Validation ou rejet par l'entreprise d'un paiement déclaré ou d'une session de passerelle. */
export async function decideEncaissement(companyId, factureId, encaissementId, decision) {
  if (decision !== "valider" && decision !== "rejeter") throw httpError(400, "Décision inconnue.");
  return tx(async (db) => {
    const facture = await getFactureById(factureId, companyId, db);
    if (!facture) throw httpError(404, "Facture introuvable");
    const enc = await db.one(
      `SELECT * FROM encaissements WHERE id = ? AND company_id = ? AND facture_id = ?`,
      [Number(encaissementId), companyId, facture.id],
    );
    if (!enc) throw httpError(404, "Paiement introuvable");
    if (!ENC_VALIDATABLE.has(enc.statut)) {
      throw httpError(409, "Ce paiement n'est plus en attente de validation.");
    }
    if (decision === "rejeter") {
      await db.run(`UPDATE encaissements SET statut = ? WHERE id = ?`, [ENC_REJECTED, enc.id]);
      return { facture, encaissement: mapEncaissementRow({ ...enc, statut: ENC_REJECTED }) };
    }
    if (Number(enc.montant) > facture.solde + 0.01) {
      throw httpError(409, `Le montant dépasse le solde restant (${facture.soldeAffiche}).`);
    }
    await db.run(`UPDATE encaissements SET statut = ? WHERE id = ?`, [ENC_CONFIRMED, enc.id]);
    return {
      facture: await settleFacture(facture.id, companyId, db),
      encaissement: mapEncaissementRow({ ...enc, statut: ENC_CONFIRMED }),
    };
  });
}

/**
 * Remplace toutes les factures d'une entreprise (seed).
 * @param {number} companyId
 * @param {Array} factures
 * @param {Record<string, {description?: string, lignes?: Array}>} [detailsById]
 */
export async function replaceCompanyFactures(companyId, factures, detailsById = {}) {
  const list = Array.isArray(factures) ? factures : [];

  await tx(async (db) => {
    await db.run(`DELETE FROM facture_lignes WHERE company_id = ?`, [companyId]);
    await db.run(`DELETE FROM factures WHERE company_id = ?`, [companyId]);

    for (const item of list) {
      const detail = detailsById[String(item.id)] || {};
      const lignes = normalizeLignes(detail.lignes || item.lignes || []);
      const totals = computeTotals(lignes, item.rabaisFcfa || "");
      const dateIso = parseFactureIsoDate(item.dateIso ?? item.date) || todayIso();
      const dateEcheance =
        parseFactureIsoDate(item.dateEcheance) ||
        addDaysIso(dateIso, extractDelaiDays(item.paiement?.conditionDelai));
      const fallbackTtc = Math.max(0, roundTo(parseAmount(item.total), 2));
      const hasLines = lignes.length > 0;

      await db.run(
        `INSERT INTO factures (
          id, company_id, nom, facture, client, client_id, date, date_iso, date_echeance,
          total, montant_ht, montant_tva, rabais_montant, montant_ttc, devise,
          statut, description, code_promo, rabais_fcfa
        ) VALUES (
          @id, @companyId, @nom, @facture, @client, @clientId, @date, @dateIso, @dateEcheance,
          @total, @montantHt, @montantTva, @rabaisMontant, @montantTtc, @devise,
          @statut, @description, @codePromo, @rabaisFcfa
        )`,
        {
          id: item.id,
          companyId,
          nom: item.nom || `Facture${item.facture || item.id}`,
          facture: String(item.facture || item.id),
          client: item.client || "",
          clientId: item.clientId ?? null,
          date: item.date || isoToFrLabel(dateIso),
          dateIso,
          dateEcheance,
          total: item.total || totals.totalDisplay,
          montantHt: hasLines ? totals.totalHT : fallbackTtc,
          montantTva: hasLines ? totals.montantTVA : 0,
          rabaisMontant: totals.rabaisMontant,
          montantTtc: hasLines ? totals.montantTTC : fallbackTtc,
          devise: normalizeCurrency(item.devise) || detectCurrency(item.total) || null,
          statut: item.statut || "En attente",
          description: detail.description || item.description || null,
          codePromo: item.codePromo || null,
          rabaisFcfa: item.rabaisFcfa || null,
        },
      );

      await replaceLignes(db, item.id, companyId, lignes);
    }
  });

  return listFactures(companyId);
}

function mapRelanceRow(row) {
  return {
    id: row.id,
    factureId: row.facture_id,
    canal: row.canal || "mail",
    destinataire: row.destinataire || "",
    statut: row.statut || "envoyée",
    message: row.message || "",
    joursRetard: Number(row.jours_retard || 0),
    actorId: row.actor_id ?? null,
    createdAt: row.created_at || null,
  };
}

async function resolveFactureContact(companyId, facture) {
  if (facture.clientId != null) {
    const byId = await one(
      `SELECT id, nom, email, telephone FROM clients
       WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
      [Number(facture.clientId), companyId],
    );
    if (byId) return byId;
  }
  const clientName = String(facture.client || "").trim();
  if (!clientName) return null;
  return one(
    `SELECT id, nom, email, telephone FROM clients
     WHERE company_id = ? AND deleted_at IS NULL AND LOWER(TRIM(nom)) = LOWER(TRIM(?))
     ORDER BY id DESC LIMIT 1`,
    [companyId, clientName],
  );
}

export async function listFactureRelances(companyId, factureId) {
  const facture = await getFactureById(factureId, companyId);
  if (!facture) throw httpError(404, "Facture introuvable");
  const rows = await many(
    `SELECT * FROM facture_relances
     WHERE company_id = ? AND facture_id = ?
     ORDER BY id DESC`,
    [companyId, facture.id],
  );
  return rows.map(mapRelanceRow);
}

export async function relancerFacture(companyId, factureId, payload = {}) {
  const facture = await getFactureById(factureId, companyId);
  if (!facture) throw httpError(404, "Facture introuvable");
  if (facture.statut === DRAFT_STATUS) {
    throw httpError(400, "Un brouillon ne peut pas être relancé. Émettez la facture d'abord.");
  }
  if (facture.statut === CANCELLED_STATUS) {
    throw httpError(400, "Une facture refusée/annulée ne peut pas être relancée.");
  }
  if (facture.solde <= 0.009) {
    throw httpError(400, "Cette facture est déjà soldée.");
  }

  const canal = payload.canal === "sms" ? "sms" : "mail";
  const rawTo = String(payload.to || "").trim();
  const contact = await resolveFactureContact(companyId, facture);
  const destinataire =
    rawTo && rawTo !== "—"
      ? rawTo
      : canal === "sms"
        ? String(contact?.telephone || "").trim()
        : String(contact?.email || "").trim();

  if (!destinataire || destinataire === "—") {
    throw httpError(
      400,
      canal === "sms"
        ? "Aucun numéro de téléphone renseigné pour ce client."
        : "Aucune adresse e-mail renseignée pour ce client.",
    );
  }

  const customMessage = String(payload.message || "").trim();
  const nextCount = Number(facture.relancesCount || 0) + 1;
  const paiement = facture.paiement || {};
  const lienPaiement = paiement.lienPaiement || paiement.lienPublic || "";

  let delivery = { sent: false, simulated: true };
  if (canal === "mail") {
    delivery = await sendInvoiceReminderEmail({
      to: destinataire,
      clientName: facture.client || contact?.nom || "",
      factureNumero: facture.facture,
      dateEmission: facture.date,
      dateEcheance: facture.dateEcheanceAffiche || facture.dateEcheance || "",
      total: facture.total,
      soldeAffiche: facture.soldeAffiche,
      enRetard: facture.enRetard,
      joursRetard: facture.joursRetard,
      relancesCount: nextCount,
      customMessage,
      lienPaiement,
      passerelleNom: paiement.passerelleNom || "",
      compteBanque: paiement.afficherCompte ? paiement.compteBanque || "" : "",
      compteNumero: paiement.afficherCompte ? paiement.compteNumero || "" : "",
      modeNom: paiement.modeNom || "",
      modeCategorie: paiement.modeCategorie || "",
      modeOperateur: paiement.modeOperateur || "",
      modeNumero: paiement.modeNumero || "",
    });
  }

  const statut = delivery.sent ? "envoyée" : "simulée";
  const today = todayIso();

  const relanceId = await tx(async (db) => {
    const { id } = await db.run(
      `INSERT INTO facture_relances (
        company_id, facture_id, canal, destinataire, statut, message, jours_retard, actor_id
      ) VALUES (
        @companyId, @factureId, @canal, @destinataire, @statut, @message, @joursRetard, @actorId
      )`,
      {
        companyId,
        factureId: facture.id,
        canal,
        destinataire,
        statut,
        message: customMessage || null,
        joursRetard: facture.joursRetard || 0,
        actorId: payload.actorId != null ? Number(payload.actorId) : null,
      },
    );
    await db.run(
      `UPDATE factures
       SET relances_count = COALESCE(relances_count, 0) + 1,
           derniere_relance_at = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND company_id = ?`,
      [today, facture.id, companyId],
    );
    return id;
  });

  const relanceRow = await one(`SELECT * FROM facture_relances WHERE id = ?`, [relanceId]);
  return {
    relance: mapRelanceRow(relanceRow),
    facture: await getFactureById(facture.id, companyId),
    delivery,
  };
}

export async function relancerFacturesEnRetard(companyId, { actorId = null, message = "" } = {}) {
  const overdue = await listFactures(companyId, { enRetard: true });
  const today = todayIso();
  const relances = [];
  let dejaRelanceesAujourdhui = 0;
  let sansEmail = 0;

  for (const facture of overdue) {
    if (facture.derniereRelanceAt === today) {
      dejaRelanceesAujourdhui += 1;
      continue;
    }
    const contact = await resolveFactureContact(companyId, facture);
    const email = String(contact?.email || "").trim();
    if (!email || email === "—") {
      sansEmail += 1;
      continue;
    }
    const res = await relancerFacture(companyId, facture.id, {
      canal: "mail",
      to: email,
      message,
      actorId,
    });
    relances.push(res.relance);
  }

  return {
    totalEnRetard: overdue.length,
    envoyeesCount: relances.length,
    dejaRelanceesAujourdhui,
    sansEmail,
    relances,
  };
}
