import { mapCongeRow } from "../db.js";
import { many, one, run } from "../db/client.js";
import { validateCongeAgainstSolde } from "../domain/congesSolde.js";
import { syncEmployeStatutFromConges } from "./employesService.js";

export async function listConges(companyId, filters = {}) {
  let sql = "SELECT * FROM conges WHERE company_id = @companyId";
  const params = { companyId };

  if (filters.employeId != null && filters.employeId !== "") {
    sql += " AND employe_id = @employeId";
    params.employeId = Number(filters.employeId);
  }
  if (filters.statut) {
    sql += " AND statut = @statut";
    params.statut = filters.statut;
  }

  sql += " ORDER BY id DESC";

  return (await many(sql, params)).map(mapCongeRow);
}

export async function getCongeById(id, companyId) {
  const row = await one("SELECT * FROM conges WHERE id = ? AND company_id = ?", [
    Number(id),
    companyId,
  ]);
  return mapCongeRow(row);
}

export function getCongesForEmploye(companyId, employeId) {
  return listConges(companyId, { employeId });
}

export async function createConge(companyId, payload) {
  const employeId = Number(payload.employeId);
  const allForEmploye = await getCongesForEmploye(companyId, employeId);

  const check = validateCongeAgainstSolde({
    employeId,
    nbJours: payload.nbJours,
    typeConge: payload.typeConge,
    conges: allForEmploye,
  });

  if (!check.ok) {
    const err = new Error(check.message);
    err.status = 400;
    err.code = "SOLDE_INSUFFISANT";
    throw err;
  }

  const extra = {};
  if (payload.chronologie) extra.chronologie = payload.chronologie;
  if (payload.justificatif) extra.justificatif = payload.justificatif;
  if (payload.demiJournee) extra.demiJournee = payload.demiJournee;

  const { id } = await run(
    `
    INSERT INTO conges (
      company_id, reference, employe_id, full_name, departement, type_conge,
      date_debut, date_fin, date_debut_label, date_fin_label, nb_jours,
      motif, statut, date_demande, valide_par, commentaire_rh, avatar_url, extra_data
    ) VALUES (
      @companyId, @reference, @employeId, @fullName, @departement, @typeConge,
      @dateDebut, @dateFin, @dateDebutLabel, @dateFinLabel, @nbJours,
      @motif, @statut, @dateDemande, @validePar, @commentaireRh, @avatarUrl, @extraData
    )
  `,
    {
      companyId,
      reference: payload.reference || `CG-${Date.now()}`,
      employeId,
      fullName: payload.fullName || null,
      departement: payload.departement || null,
      typeConge: payload.typeConge,
      dateDebut: payload.dateDebut || null,
      dateFin: payload.dateFin || null,
      dateDebutLabel: payload.dateDebutLabel || null,
      dateFinLabel: payload.dateFinLabel || null,
      nbJours: Number(payload.nbJours),
      motif: payload.motif || null,
      statut: payload.statut || "En attente",
      dateDemande: payload.dateDemande || null,
      validePar: payload.validePar || "—",
      commentaireRh: payload.commentaireRh || "",
      avatarUrl: payload.avatarUrl ?? null,
      extraData: Object.keys(extra).length ? JSON.stringify(extra) : null,
    },
  );

  return getCongeById(id, companyId);
}

export async function updateCongeStatut(companyId, id, { statut, validePar, commentaireRh }) {
  const existing = await getCongeById(id, companyId);
  if (!existing) {
    const err = new Error("Demande de congé introuvable");
    err.status = 404;
    throw err;
  }

  if (statut === "Validé") {
    const all = await listConges(companyId, { employeId: existing.employeId });
    const check = validateCongeAgainstSolde({
      employeId: existing.employeId,
      nbJours: existing.nbJours,
      typeConge: existing.typeConge,
      conges: all,
      excludeCongeId: id,
    });
    if (!check.ok) {
      const err = new Error(check.message);
      err.status = 400;
      err.code = "SOLDE_INSUFFISANT";
      throw err;
    }
  }

  await run(
    `
    UPDATE conges SET
      statut = @statut,
      valide_par = @validePar,
      commentaire_rh = @commentaireRh,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = @id AND company_id = @companyId
  `,
    {
      id: Number(id),
      companyId,
      statut,
      validePar: validePar || existing.validePar,
      commentaireRh: commentaireRh ?? existing.commentaireRh,
    },
  );

  await syncEmployeStatutFromConges(companyId, existing.employeId);

  return getCongeById(id, companyId);
}

/** Annulation par l'employé — uniquement si la demande est encore en attente. */
export async function cancelCongeForEmploye(companyId, congeId, employeId) {
  const existing = await getCongeById(congeId, companyId);
  if (!existing || Number(existing.employeId) !== Number(employeId)) {
    const err = new Error("Demande introuvable");
    err.status = 404;
    throw err;
  }

  if (existing.statut !== "En attente") {
    const err = new Error(
      "Seules les demandes en attente peuvent être annulées.",
    );
    err.status = 400;
    throw err;
  }

  await run("DELETE FROM conges WHERE id = ? AND company_id = ?", [
    Number(congeId),
    companyId,
  ]);

  return { ok: true, id: Number(congeId) };
}
