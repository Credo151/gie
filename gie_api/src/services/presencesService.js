import { many, one, run, tx } from "../db/client.js";

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function formatDateLabel(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("fr-FR");
}

function parseTime(value) {
  if (!value || value === "—") return null;
  const match = String(value).trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function computeHeuresTravaillees(heureEntree, heureSortie) {
  const start = parseTime(heureEntree);
  const end = parseTime(heureSortie);
  if (start == null || end == null || end <= start) return "—";
  const totalMinutes = end - start;
  const hours = Math.floor(totalMinutes / 60);
  const label = hours <= 1 ? "heure" : "heures";
  return `${hours} ${label}`;
}

function inferStatut(heureEntree, heureSortie, existingStatut) {
  if (!heureEntree || heureEntree === "—") {
    if (existingStatut === "En congé") return "En congé";
    return "Absent";
  }
  const start = parseTime(heureEntree);
  if (start != null && start > 8 * 60 + 30) return "En retard";
  if (existingStatut === "Absent" || existingStatut === "En congé") {
    return "Présent";
  }
  return existingStatut || "Présent";
}

export function mapPresenceRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    date: row.date || "",
    dateLabel: row.date_label || formatDateLabel(row.date),
    employeId: row.employe_id,
    fullName: row.full_name || "",
    departement: row.departement || "",
    heureEntree: row.heure_entree || "—",
    heureSortie: row.heure_sortie || "—",
    statut: row.statut || "Présent",
    statutEmploye: row.statut_employe || "Actif",
    heuresTravaillees:
      row.heures_travaillees ||
      computeHeuresTravaillees(row.heure_entree, row.heure_sortie),
    validationRh: row.validation_rh || "NON",
    avatarUrl: row.avatar_url ?? null,
  };
}

function presenceBaseQuery() {
  return `SELECT * FROM presences WHERE deleted_at IS NULL`;
}

function normalizePayload(payload = {}, existing = null) {
  const heureEntree =
    payload.heureEntree !== undefined
      ? String(payload.heureEntree || "—").trim() || "—"
      : existing?.heureEntree || "—";
  const heureSortie =
    payload.heureSortie !== undefined
      ? String(payload.heureSortie || "—").trim() || "—"
      : existing?.heureSortie || "—";

  const statut =
    payload.statut ||
    inferStatut(heureEntree, heureSortie, existing?.statut);

  const heuresTravaillees =
    payload.heuresTravaillees !== undefined
      ? String(payload.heuresTravaillees || "—").trim() || "—"
      : computeHeuresTravaillees(heureEntree, heureSortie);

  return {
    date: String(payload.date || existing?.date || "").trim(),
    dateLabel:
      payload.dateLabel ||
      formatDateLabel(payload.date || existing?.date),
    employeId:
      payload.employeId !== undefined
        ? Number(payload.employeId)
        : Number(existing?.employeId),
    fullName: String(payload.fullName || existing?.fullName || "").trim(),
    departement: String(
      payload.departement || existing?.departement || "",
    ).trim(),
    heureEntree,
    heureSortie,
    statut,
    statutEmploye:
      payload.statutEmploye || existing?.statutEmploye || "Actif",
    heuresTravaillees,
    validationRh:
      payload.validationRh || existing?.validationRh || "NON",
    avatarUrl:
      payload.avatarUrl !== undefined
        ? payload.avatarUrl
        : existing?.avatarUrl ?? null,
  };
}

function presenceParams(fields, extra = {}) {
  return {
    ...extra,
    date: fields.date,
    dateLabel: fields.dateLabel,
    employeId: fields.employeId,
    fullName: fields.fullName,
    departement: fields.departement || null,
    heureEntree: fields.heureEntree,
    heureSortie: fields.heureSortie,
    statut: fields.statut,
    statutEmploye: fields.statutEmploye,
    heuresTravaillees: fields.heuresTravaillees,
    validationRh: fields.validationRh,
    avatarUrl: fields.avatarUrl,
  };
}

export async function listPresences(companyId) {
  const rows = await many(
    `${presenceBaseQuery()} AND company_id = ?
     ORDER BY date DESC, full_name ASC, id DESC`,
    [companyId],
  );
  return rows.map(mapPresenceRow);
}

export async function getPresenceById(id, companyId) {
  const row = await one(`${presenceBaseQuery()} AND id = ? AND company_id = ?`, [
    Number(id),
    companyId,
  ]);
  return mapPresenceRow(row);
}

export async function createPresence(companyId, payload) {
  const fields = normalizePayload(payload);

  if (!fields.date) throw httpError(400, "La date est requise");
  if (!fields.employeId) throw httpError(400, "L'employé est requis");
  if (!fields.fullName) throw httpError(400, "Le nom de l'employé est requis");

  const { id } = await run(
    `INSERT INTO presences (
      company_id, date, date_label, employe_id, full_name, departement,
      heure_entree, heure_sortie, statut, statut_employe,
      heures_travaillees, validation_rh, avatar_url
    ) VALUES (
      @companyId, @date, @dateLabel, @employeId, @fullName, @departement,
      @heureEntree, @heureSortie, @statut, @statutEmploye,
      @heuresTravaillees, @validationRh, @avatarUrl
    )`,
    presenceParams(fields, { companyId }),
  );

  return getPresenceById(id, companyId);
}

export async function updatePresence(id, companyId, payload) {
  const existing = await getPresenceById(id, companyId);
  if (!existing) throw httpError(404, "Présence introuvable");

  const fields = normalizePayload(payload, existing);
  if (!fields.date) throw httpError(400, "La date est requise");
  if (!fields.fullName) throw httpError(400, "Le nom de l'employé est requis");

  await run(
    `UPDATE presences SET
      date = @date,
      date_label = @dateLabel,
      employe_id = @employeId,
      full_name = @fullName,
      departement = @departement,
      heure_entree = @heureEntree,
      heure_sortie = @heureSortie,
      statut = @statut,
      statut_employe = @statutEmploye,
      heures_travaillees = @heuresTravaillees,
      validation_rh = @validationRh,
      avatar_url = @avatarUrl,
      updated_at = CURRENT_TIMESTAMP
     WHERE id = @id AND company_id = @companyId AND deleted_at IS NULL`,
    presenceParams(fields, { id: Number(id), companyId }),
  );

  return getPresenceById(id, companyId);
}

export async function deletePresence(id, companyId) {
  const existing = await getPresenceById(id, companyId);
  if (!existing) throw httpError(404, "Présence introuvable");

  await run(
    `UPDATE presences
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [Number(id), companyId],
  );

  return { id: Number(id), deleted: true };
}

export async function replaceCompanyPresences(companyId, presences) {
  const list = Array.isArray(presences) ? presences : [];

  await tx(async (db) => {
    await db.run(`DELETE FROM presences WHERE company_id = ?`, [companyId]);

    for (const presence of list) {
      await db.run(
        `INSERT INTO presences (
          id, company_id, date, date_label, employe_id, full_name, departement,
          heure_entree, heure_sortie, statut, statut_employe,
          heures_travaillees, validation_rh, avatar_url
        ) VALUES (
          @id, @companyId, @date, @dateLabel, @employeId, @fullName, @departement,
          @heureEntree, @heureSortie, @statut, @statutEmploye,
          @heuresTravaillees, @validationRh, @avatarUrl
        )`,
        {
          id: presence.id,
          companyId,
          date: presence.date,
          dateLabel: presence.dateLabel || formatDateLabel(presence.date),
          employeId: presence.employeId,
          fullName: presence.fullName,
          departement: presence.departement || null,
          heureEntree: presence.heureEntree || "—",
          heureSortie: presence.heureSortie || "—",
          statut: presence.statut || "Présent",
          statutEmploye: presence.statutEmploye || "Actif",
          heuresTravaillees:
            presence.heuresTravaillees ||
            computeHeuresTravaillees(presence.heureEntree, presence.heureSortie),
          validationRh: presence.validationRh || "NON",
          avatarUrl: presence.avatarUrl ?? null,
        },
      );
    }
  });

  return listPresences(companyId);
}
