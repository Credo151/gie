import { many, one, run, tx } from "../db/client.js";
import {
  computeTotals,
  getFactureById,
  parseAmount,
  settleFacture,
} from "./facturesService.js";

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

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function normalizeLignes(raw) {
  return (Array.isArray(raw) ? raw : [])
    .map((row) => ({
      nom: String(row?.nom ?? "").trim(),
      quantite: String(row?.quantite ?? "").trim(),
      prixUnitaire: String(row?.prixUnitaire ?? row?.prix ?? "").trim(),
      tva: String(row?.tva ?? row?.taxe ?? "0").trim() || "0",
    }))
    .filter((row) => row.nom || row.prixUnitaire);
}

function mapLigne(row) {
  return {
    id: row.id,
    nom: row.nom || "",
    quantite: row.quantite || "",
    prixUnitaire: row.prix_unitaire || "",
    tva: row.tva || "0",
  };
}

function mapNote(row, lignes = undefined) {
  if (!row) return null;
  const note = {
    id: row.id,
    numero: row.numero,
    date: row.date || "",
    client: row.client || "",
    clientId: row.client_id ?? null,
    factureId: row.facture_id ?? null,
    factureNumero: row.facture_numero || "",
    motif: row.motif || "",
    montantHt: Number(row.montant_ht || 0),
    montantTva: Number(row.montant_tva || 0),
    montantTtc: Number(row.montant_ttc || 0),
    total: row.total || "0",
    devise: row.devise || "",
    statut: row.statut || "Émise",
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
  if (lignes !== undefined) note.lignes = lignes;
  return note;
}

async function listLignes(db, noteId, companyId) {
  const rows = await db.many(
    `SELECT * FROM note_credit_lignes
     WHERE note_id = ? AND company_id = ?
     ORDER BY sort_order ASC, id ASC`,
    [noteId, companyId],
  );
  return rows.map(mapLigne);
}

async function replaceLignes(db, noteId, companyId, lignes) {
  await db.run(
    `DELETE FROM note_credit_lignes WHERE note_id = ? AND company_id = ?`,
    [noteId, companyId],
  );
  for (const [index, ligne] of lignes.entries()) {
    await db.run(
      `INSERT INTO note_credit_lignes (
        note_id, company_id, nom, quantite, prix_unitaire, tva, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        noteId,
        companyId,
        ligne.nom,
        ligne.quantite,
        ligne.prixUnitaire,
        ligne.tva,
        index,
      ],
    );
  }
}

export async function nextNoteNumero(companyId, db = { many }) {
  const year = new Date().getFullYear();
  const prefix = `NC-${year}-`;
  const rows = await db.many(
    `SELECT numero FROM notes_credit WHERE company_id = ? AND numero LIKE ?`,
    [companyId, `${prefix}%`],
  );
  let max = 0;
  for (const row of rows) {
    const n = Number(String(row.numero || "").slice(prefix.length));
    if (Number.isFinite(n)) max = Math.max(max, n);
  }
  return `${prefix}${String(max + 1).padStart(4, "0")}`;
}

async function prepareNote(companyId, payload, previous = null) {
  const factureId = Number(payload.factureId ?? previous?.factureId);
  const facture = await getFactureById(factureId, companyId);
  if (!facture) throw httpError(400, "Choisissez la facture d'origine.");
  if (facture.statut === "Brouillon" || facture.statut === "Refusée") {
    throw httpError(400, "On ne peut pas émettre d'avoir sur un brouillon ou une facture annulée.");
  }

  const lignes = normalizeLignes(payload.lignes ?? payload.rows ?? previous?.lignes);
  if (!lignes.some((row) => row.nom && parseAmount(row.prixUnitaire) > 0)) {
    throw httpError(400, "Ajoutez au moins une ligne avec une désignation et un prix.");
  }
  const motif = String(payload.motif ?? previous?.motif ?? "").trim();
  if (!motif) throw httpError(400, "Écrivez le motif de la note.");

  const client = String(payload.client ?? payload.clientName ?? previous?.client ?? facture.client ?? "").trim();
  if (!client) throw httpError(400, "Indiquez le client.");

  const rawTotals = computeTotals(lignes, 0);
  const totals = {
    totalHT: Math.round(rawTotals.totalHT * 100) / 100,
    montantTVA: Math.round(rawTotals.montantTVA * 100) / 100,
    montantTTC: Math.round(rawTotals.montantTTC * 100) / 100,
  };
  if (totals.montantTTC <= 0) throw httpError(400, "Le montant de l'avoir doit être supérieur à zéro.");

  let disponible = Number(facture.solde ?? facture.montantDu ?? 0);
  if (
    previous &&
    previous.statut === "Émise" &&
    Number(previous.factureId) === Number(facture.id)
  ) {
    disponible += Number(previous.montantTtc || 0);
  }
  if (totals.montantTTC > disponible + 0.01) {
    throw httpError(
      400,
      `L'avoir (${formatAmountFr(totals.montantTTC)} ${facture.devise || ""}) dépasse le solde de la facture (${formatAmountFr(disponible)} ${facture.devise || ""}).`,
    );
  }

  const clientIdRaw = payload.clientId ?? previous?.clientId ?? facture.clientId;
  const clientId = Number(clientIdRaw);

  return {
    facture,
    lignes,
    motif,
    client,
    clientId: Number.isFinite(clientId) ? clientId : null,
    date: String(payload.date || previous?.date || todayIso()).trim() || todayIso(),
    totals,
    devise: facture.devise || null,
    total: `${formatAmountFr(totals.montantTTC)} ${facture.devise || "XOF"}`,
  };
}

export async function listNotesCredit(companyId) {
  const rows = await many(
    `SELECT * FROM notes_credit
     WHERE company_id = ? AND deleted_at IS NULL
     ORDER BY created_at DESC, id DESC`,
    [companyId],
  );
  return rows.map((row) => mapNote(row));
}

export async function getNoteCreditById(id, companyId, db = { many, one }) {
  const row = await db.one(
    `SELECT * FROM notes_credit
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [Number(id), companyId],
  );
  if (!row) return null;
  return mapNote(row, await listLignes(db, row.id, companyId));
}

export async function createNoteCredit(companyId, payload) {
  const fields = await prepareNote(companyId, payload);
  return tx(async (db) => {
    const numero = await nextNoteNumero(companyId, db);
    const { id } = await db.run(
      `INSERT INTO notes_credit (
        company_id, numero, date, client, client_id, facture_id, facture_numero,
        motif, montant_ht, montant_tva, montant_ttc, total, devise, statut
      ) VALUES (
        @companyId, @numero, @date, @client, @clientId, @factureId, @factureNumero,
        @motif, @montantHt, @montantTva, @montantTtc, @total, @devise, 'Émise'
      )`,
      {
        companyId,
        numero,
        date: fields.date,
        client: fields.client,
        clientId: fields.clientId,
        factureId: fields.facture.id,
        factureNumero: fields.facture.facture || "",
        motif: fields.motif,
        montantHt: fields.totals.totalHT,
        montantTva: fields.totals.montantTVA,
        montantTtc: fields.totals.montantTTC,
        total: fields.total,
        devise: fields.devise,
      },
    );
    await replaceLignes(db, id, companyId, fields.lignes);
    await settleFacture(fields.facture.id, companyId, db);
    return getNoteCreditById(id, companyId, db);
  });
}

export async function updateNoteCredit(id, companyId, payload) {
  const noteId = Number(id);
  const previous = await getNoteCreditById(noteId, companyId);
  if (!previous) throw httpError(404, "Note de crédit introuvable");
  const fields = await prepareNote(companyId, payload, previous);

  return tx(async (db) => {
    await db.run(
      `UPDATE notes_credit SET
        date = @date,
        client = @client,
        client_id = @clientId,
        facture_id = @factureId,
        facture_numero = @factureNumero,
        motif = @motif,
        montant_ht = @montantHt,
        montant_tva = @montantTva,
        montant_ttc = @montantTtc,
        total = @total,
        devise = @devise,
        updated_at = CURRENT_TIMESTAMP
       WHERE id = @id AND company_id = @companyId AND deleted_at IS NULL`,
      {
        id: noteId,
        companyId,
        date: fields.date,
        client: fields.client,
        clientId: fields.clientId,
        factureId: fields.facture.id,
        factureNumero: fields.facture.facture || "",
        motif: fields.motif,
        montantHt: fields.totals.totalHT,
        montantTva: fields.totals.montantTVA,
        montantTtc: fields.totals.montantTTC,
        total: fields.total,
        devise: fields.devise,
      },
    );
    await replaceLignes(db, noteId, companyId, fields.lignes);
    await settleFacture(fields.facture.id, companyId, db);
    if (Number(previous.factureId) !== Number(fields.facture.id)) {
      await settleFacture(previous.factureId, companyId, db);
    }
    return getNoteCreditById(noteId, companyId, db);
  });
}

export async function deleteNoteCredit(id, companyId) {
  const previous = await getNoteCreditById(id, companyId);
  if (!previous) throw httpError(404, "Note de crédit introuvable");
  await run(
    `UPDATE notes_credit
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [previous.id, companyId],
  );
  await settleFacture(previous.factureId, companyId);
  return { id: previous.id, deleted: true };
}
