import crypto from "node:crypto";
import { many, one, run, tx } from "../db/client.js";
import { detectCurrency, normalizeCurrency } from "../utils/currency.js";
import { synchroniserFactureQuitus } from "./quitusTiersSync.js";

const PAID_STATUS = "Payé";
const DRAFT_STATUS = "Brouillon";
const CANCELLED_STATUS = "Refusée";
const CREDITED_STATUS = "Créditée";
const PARTIAL_STATUS = "Partiellement payée";
const SETTLEMENT_STATUSES = new Set([PAID_STATUS, CREDITED_STATUS, PARTIAL_STATUS]);
const PAY_TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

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
  const rabais = parseAmount(rabaisFcfa);
  const montantTTC = Math.max(0, totalHT + montantTVA - rabais);
  return {
    totalHT,
    montantTVA,
    montantTTC,
    totalDisplay: `${formatAmountFr(montantTTC)} FCFA`,
  };
}

function todayLabel() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

function mapLigneRow(row) {
  return {
    id: row.id,
    nom: row.nom || "",
    quantite: row.quantite || "",
    prixUnitaire: row.prix_unitaire || "",
    tva: row.tva || "18",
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
  const base = {
    id: row.id,
    nom: row.nom,
    facture: row.facture,
    client: row.client || "",
    clientId: row.client_id ?? null,
    date: row.date || "",
    total: row.total || "0 FCFA",
    devise: row.devise || detectCurrency(row.total) || null,
    statut: row.statut || "En attente",
    description: row.description || "",
    codePromo: row.code_promo || "",
    rabaisFcfa: row.rabais_fcfa || "",
    paiement: withStoredToken(parsePaiement(row.paiement_json), row.pay_token),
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
    .map((r) => ({
      nom: String(r.nom || "").trim(),
      quantite: String(r.quantite ?? "").trim(),
      prixUnitaire: String(r.prixUnitaire ?? r.prix ?? "").trim(),
      tva: String(r.tva ?? r.taxe ?? "18").trim() || "18",
    }))
    .filter((r) => r.nom || r.quantite || r.prixUnitaire);
}

async function replaceLignes(db, factureId, companyId, lignes) {
  await db.run(`DELETE FROM facture_lignes WHERE facture_id = ? AND company_id = ?`, [
    factureId,
    companyId,
  ]);

  for (const [index, ligne] of lignes.entries()) {
    await db.run(
      `INSERT INTO facture_lignes (
        facture_id, company_id, nom, quantite, prix_unitaire, tva, sort_order
      ) VALUES (
        @factureId, @companyId, @nom, @quantite, @prixUnitaire, @tva, @sortOrder
      )`,
      {
        factureId,
        companyId,
        nom: ligne.nom,
        quantite: ligne.quantite,
        prixUnitaire: ligne.prixUnitaire,
        tva: ligne.tva,
        sortOrder: index,
      },
    );
  }
}

async function nextFactureNumero(db, companyId) {
  const rows = await db.many(
    `SELECT facture FROM factures
     WHERE company_id = ? AND deleted_at IS NULL`,
    [companyId],
  );

  let max = 1000;
  for (const row of rows) {
    const n = Number(String(row.facture || "").replace(/\D/g, ""));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return String(max + 1);
}

function normalizePayload(payload = {}, existing = {}) {
  const lignes = normalizeLignes(
    payload.lignes ?? payload.rows ?? existing.lignes,
  );
  const rabaisFcfa = String(
    payload.rabaisFcfa ?? payload.rabais ?? existing.rabaisFcfa ?? "",
  ).trim();
  const totals = computeTotals(lignes, rabaisFcfa);
  const total = String(payload.total ?? totals.totalDisplay).trim();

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
    date: String(payload.date ?? existing.date ?? todayLabel()).trim(),
    total,
    devise:
      normalizeCurrency(payload.devise) ||
      (payload.total != null ? detectCurrency(total) : "") ||
      normalizeCurrency(existing.devise) ||
      detectCurrency(total) ||
      null,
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
    lignes,
    paiement:
      payload.paiement !== undefined
        ? payload.paiement
        : existing.paiement ?? null,
  };
}

const sharedClient = { many, one, run };

/** Un PATCH ne peut pas solder une facture : seuls un encaissement ou un avoir le font. */
function settlementStatut(requested, existing) {
  if (!SETTLEMENT_STATUSES.has(requested)) return requested;
  return existing || "En attente";
}

function moneyLabel(amount, devise) {
  return `${formatAmountFr(amount)} ${devise || "XOF"}`;
}

function applyBalance(facture, avoir, encaisse) {
  const total = parseAmount(facture.total);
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
  return {
    ...facture,
    statut,
    devise,
    montantDu: total,
    totalAvoir: credit,
    totalEncaisse: paid,
    solde,
    soldeAffiche: moneyLabel(solde, devise),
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

export async function listFactures(companyId) {
  const rows = await many(
    `SELECT * FROM factures
     WHERE company_id = ? AND deleted_at IS NULL
     ORDER BY created_at DESC, id DESC`,
    [companyId],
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
  const creditMap = new Map(credits.map((row) => [Number(row.factureId), Number(row.total || 0)]));
  const payMap = new Map(payments.map((row) => [Number(row.factureId), Number(row.total || 0)]));
  return rows.map((row) => {
    const facture = mapFactureRow(row);
    return applyBalance(facture, creditMap.get(facture.id) || 0, payMap.get(facture.id) || 0);
  });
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

export async function createFacture(companyId, payload) {
  const fields = normalizePayload(payload);

  if (!fields.client && !fields.lignes.length) {
    throw httpError(400, "Client ou lignes de facture requis");
  }

  const { paiement, payToken } = securePaiement(fields.paiement, null);

  const created = await tx(async (db) => {
    const facture = fields.facture || (await nextFactureNumero(db, companyId));
    const nom = fields.nom || `Facture${facture}`;

    const { id } = await db.run(
      `INSERT INTO factures (
        company_id, nom, facture, client, client_id, date, total, devise, statut,
        description, code_promo, rabais_fcfa, paiement_json, pay_token
      ) VALUES (
        @companyId, @nom, @facture, @client, @clientId, @date, @total, @devise, @statut,
        @description, @codePromo, @rabaisFcfa, @paiementJson, @payToken
      )`,
      {
        companyId,
        nom,
        facture,
        client: fields.client,
        clientId: Number.isFinite(fields.clientId) ? fields.clientId : null,
        date: fields.date,
        total: fields.total,
        devise: fields.devise,
        statut: fields.statut || "En attente",
        description: fields.description || null,
        codePromo: fields.codePromo || null,
        rabaisFcfa: fields.rabaisFcfa || null,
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

  const fields = normalizePayload(payload, existing);
  if (!fields.nom) fields.nom = existing.nom;
  if (!fields.facture) fields.facture = existing.facture;

  const updated = await tx(async (db) => {
    const current = await db.one("SELECT pay_token FROM factures WHERE id = ?", [factureId]);
    const { paiement, payToken } = securePaiement(fields.paiement, current?.pay_token || null);
    await db.run(
      `UPDATE factures SET
        nom = @nom,
        facture = @facture,
        client = @client,
        client_id = @clientId,
        date = @date,
        total = @total,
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
        date: fields.date,
        total: fields.total,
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
     WHERE company_id = ? AND facture_id = ? AND reference = ? AND statut = 'confirmé'`,
    [companyId, factureId, reference],
  );
  if (dup) throw httpError(409, "Cette référence est déjà enregistrée pour cette facture.");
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

export async function confirmPaiementByToken(token, { reference = "", sessionId = "" } = {}) {
  const row = await findFactureRowByPayToken(token);
  if (!row) throw httpError(404, "Lien de paiement introuvable");

  if (sessionId) {
    const pending = await one(
      `SELECT * FROM encaissements
       WHERE company_id = ? AND facture_id = ? AND reference = ? AND statut = 'en_attente'`,
      [row.company_id, row.id, String(sessionId)],
    );
    if (!pending) {
      const already = await one(
        `SELECT id FROM encaissements
         WHERE company_id = ? AND facture_id = ? AND reference = ? AND statut = 'confirmé'`,
        [row.company_id, row.id, String(sessionId)],
      );
      if (already) return getFactureByPayToken(token);
      throw httpError(404, "Session de paiement introuvable.");
    }
    const current = await getFactureByPayToken(token);
    if (Number(pending.montant) > current.solde + 0.01) {
      await run(
        `UPDATE encaissements SET statut = 'échoué' WHERE id = ?`,
        [pending.id],
      );
      throw httpError(409, "Le solde a changé. Recommencez le paiement.");
    }
    await run(
      `UPDATE encaissements SET statut = 'confirmé' WHERE id = ?`,
      [pending.id],
    );
    return settleFacture(row.id, row.company_id);
  }

  const facture = await getFactureByPayToken(token);
  if (isHostedPaiement(facture.paiement)) {
    throw httpError(400, "Ce paiement se fait sur la passerelle. Ouvrez le lien de paiement.");
  }
  if (facture.solde <= 0.009) return facture;
  return (await createEncaissement(row.company_id, row.id, {
    montant: facture.solde,
    mode: facture.paiement?.modeNom || facture.paiement?.passerelleNom || "Paiement en ligne",
    reference,
    provider: "lien_public",
  })).facture;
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

      await db.run(
        `INSERT INTO factures (
          id, company_id, nom, facture, client, client_id, date, total, statut,
          description, code_promo, rabais_fcfa
        ) VALUES (
          @id, @companyId, @nom, @facture, @client, @clientId, @date, @total, @statut,
          @description, @codePromo, @rabaisFcfa
        )`,
        {
          id: item.id,
          companyId,
          nom: item.nom || `Facture${item.facture || item.id}`,
          facture: String(item.facture || item.id),
          client: item.client || "",
          clientId: item.clientId ?? null,
          date: item.date || todayLabel(),
          total: item.total || totals.totalDisplay,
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
