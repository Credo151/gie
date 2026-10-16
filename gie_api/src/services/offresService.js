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

function formatDateTimeLabel(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function mapOffreRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    reference: row.reference,
    titrePoste: row.titre_poste,
    departement: row.departement || "",
    typeContrat: row.type_contrat || "",
    lieu: row.lieu || row.ville || "",
    pays: row.pays || "",
    ville: row.ville || "",
    teletravail: row.teletravail || "Non",
    nbCandidats: Number(row.nb_candidats ?? 0),
    statut: row.statut || "Actif",
    responsableRecrutement: row.responsable_recrutement || "—",
    dateCreation: row.date_creation || "",
    dateCreationLabel:
      row.date_creation_label || formatDateTimeLabel(row.created_at),
    datePublication: row.date_publication || "",
    datePublicationLabel:
      row.date_publication_label || formatDateLabel(row.date_publication),
    dateExpiration: row.date_expiration || "",
    dateExpirationLabel:
      row.date_expiration_label || formatDateLabel(row.date_expiration),
    missions: row.missions || "",
    description: row.description || "",
    competences: row.competences || "",
    avantages: row.avantages || "",
    exigences: row.exigences || "",
  };
}

function offreBaseQuery() {
  return `SELECT * FROM offres_emploi WHERE deleted_at IS NULL`;
}

async function nextReference(companyId) {
  const year = new Date().getFullYear();
  const row = await one(
    `SELECT COUNT(*) AS count FROM offres_emploi WHERE company_id = ?`,
    [companyId],
  );
  const next = Number(row?.count || 0) + 1;
  return `OFF-${year}-${String(next).padStart(3, "0")}`;
}

function normalizePayload(payload = {}, existing = null) {
  const ville = String(payload.ville || payload.lieu || existing?.ville || "").trim();
  return {
    reference: String(payload.reference || existing?.reference || "").trim(),
    titrePoste: String(payload.titrePoste || existing?.titrePoste || "").trim(),
    departement: String(payload.departement || existing?.departement || "").trim(),
    typeContrat: payload.typeContrat || existing?.typeContrat || "CDI",
    pays: String(payload.pays || existing?.pays || "").trim(),
    ville,
    lieu: String(payload.lieu || ville || existing?.lieu || "").trim(),
    teletravail: payload.teletravail || existing?.teletravail || "Non",
    nbCandidats:
      payload.nbCandidats !== undefined
        ? Number(payload.nbCandidats)
        : Number(existing?.nbCandidats ?? 0),
    statut: payload.statut || existing?.statut || "Actif",
    responsableRecrutement:
      payload.responsableRecrutement || existing?.responsableRecrutement || "—",
    dateCreation:
      payload.dateCreation ||
      existing?.dateCreation ||
      new Date().toISOString().slice(0, 10),
    datePublication:
      payload.datePublication || existing?.datePublication || "",
    dateExpiration:
      payload.dateExpiration || existing?.dateExpiration || "",
    missions: String(payload.missions || existing?.missions || "").trim(),
    description: String(
      payload.description || payload.missions || existing?.description || "",
    ).trim(),
    competences: String(payload.competences || existing?.competences || "").trim(),
    avantages: String(payload.avantages || existing?.avantages || "").trim(),
    exigences: String(payload.exigences || existing?.exigences || "").trim(),
  };
}

export async function listOffres(companyId) {
  const rows = await many(
    `${offreBaseQuery()} AND company_id = ?
     ORDER BY created_at DESC, id DESC`,
    [companyId],
  );
  return rows.map(mapOffreRow);
}

export async function getOffreById(id, companyId) {
  const row = await one(`${offreBaseQuery()} AND id = ? AND company_id = ?`, [
    Number(id),
    companyId,
  ]);
  return mapOffreRow(row);
}

export async function createOffre(companyId, payload) {
  const fields = normalizePayload(payload);
  if (!fields.titrePoste) {
    throw httpError(400, "Le titre du poste est requis");
  }

  const reference = fields.reference || (await nextReference(companyId));
  const now = new Date().toISOString();

  const result = await run(
    `INSERT INTO offres_emploi (
        company_id, reference, titre_poste, departement, type_contrat,
        pays, ville, lieu, teletravail, nb_candidats, statut,
        responsable_recrutement, date_creation, date_creation_label,
        date_publication, date_publication_label,
        date_expiration, date_expiration_label,
        missions, description, competences, avantages, exigences
      ) VALUES (
        @companyId, @reference, @titrePoste, @departement, @typeContrat,
        @pays, @ville, @lieu, @teletravail, @nbCandidats, @statut,
        @responsableRecrutement, @dateCreation, @dateCreationLabel,
        @datePublication, @datePublicationLabel,
        @dateExpiration, @dateExpirationLabel,
        @missions, @description, @competences, @avantages, @exigences
      )`,
    {
      companyId,
      reference,
      titrePoste: fields.titrePoste,
      departement: fields.departement || null,
      typeContrat: fields.typeContrat,
      pays: fields.pays || null,
      ville: fields.ville || null,
      lieu: fields.lieu || null,
      teletravail: fields.teletravail,
      nbCandidats: fields.nbCandidats,
      statut: fields.statut,
      responsableRecrutement: fields.responsableRecrutement,
      dateCreation: fields.dateCreation,
      dateCreationLabel: formatDateTimeLabel(now),
      datePublication: fields.datePublication || fields.dateCreation,
      datePublicationLabel: formatDateLabel(
        fields.datePublication || fields.dateCreation,
      ),
      dateExpiration: fields.dateExpiration || null,
      dateExpirationLabel: formatDateLabel(fields.dateExpiration),
      missions: fields.missions || null,
      description: fields.description || null,
      competences: fields.competences || null,
      avantages: fields.avantages || null,
      exigences: fields.exigences || null,
    },
  );

  return getOffreById(result.id, companyId);
}

export async function updateOffre(id, companyId, payload) {
  const existing = await getOffreById(id, companyId);
  if (!existing) throw httpError(404, "Offre introuvable");

  const fields = normalizePayload(payload, existing);
  if (!fields.titrePoste) {
    throw httpError(400, "Le titre du poste est requis");
  }

  await run(
    `UPDATE offres_emploi SET
        reference = @reference,
        titre_poste = @titrePoste,
        departement = @departement,
        type_contrat = @typeContrat,
        pays = @pays,
        ville = @ville,
        lieu = @lieu,
        teletravail = @teletravail,
        nb_candidats = @nbCandidats,
        statut = @statut,
        responsable_recrutement = @responsableRecrutement,
        date_creation = @dateCreation,
        date_publication = @datePublication,
        date_publication_label = @datePublicationLabel,
        date_expiration = @dateExpiration,
        date_expiration_label = @dateExpirationLabel,
        missions = @missions,
        description = @description,
        competences = @competences,
        avantages = @avantages,
        exigences = @exigences,
        updated_at = CURRENT_TIMESTAMP
       WHERE id = @id AND company_id = @companyId AND deleted_at IS NULL`,
    {
      id: Number(id),
      companyId,
      reference: fields.reference || existing.reference,
      titrePoste: fields.titrePoste,
      departement: fields.departement || null,
      typeContrat: fields.typeContrat,
      pays: fields.pays || null,
      ville: fields.ville || null,
      lieu: fields.lieu || null,
      teletravail: fields.teletravail,
      nbCandidats: fields.nbCandidats,
      statut: fields.statut,
      responsableRecrutement: fields.responsableRecrutement,
      dateCreation: fields.dateCreation,
      datePublication: fields.datePublication || null,
      datePublicationLabel: formatDateLabel(fields.datePublication),
      dateExpiration: fields.dateExpiration || null,
      dateExpirationLabel: formatDateLabel(fields.dateExpiration),
      missions: fields.missions || null,
      description: fields.description || null,
      competences: fields.competences || null,
      avantages: fields.avantages || null,
      exigences: fields.exigences || null,
    },
  );

  return getOffreById(id, companyId);
}

export async function deleteOffre(id, companyId) {
  const existing = await getOffreById(id, companyId);
  if (!existing) throw httpError(404, "Offre introuvable");

  await run(
    `UPDATE offres_emploi
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [Number(id), companyId],
  );

  return { id: Number(id), deleted: true };
}

const INSERT_OFFRE_WITH_ID = `INSERT INTO offres_emploi (
        id, company_id, reference, titre_poste, departement, type_contrat,
        pays, ville, lieu, teletravail, nb_candidats, statut,
        responsable_recrutement, date_creation, date_creation_label,
        date_publication, date_publication_label,
        date_expiration, date_expiration_label,
        missions, description, competences, avantages, exigences
      ) VALUES (
        @id, @companyId, @reference, @titrePoste, @departement, @typeContrat,
        @pays, @ville, @lieu, @teletravail, @nbCandidats, @statut,
        @responsableRecrutement, @dateCreation, @dateCreationLabel,
        @datePublication, @datePublicationLabel,
        @dateExpiration, @dateExpirationLabel,
        @missions, @description, @competences, @avantages, @exigences
      )`;

export async function replaceCompanyOffres(companyId, offres) {
  const list = Array.isArray(offres) ? offres : [];

  await tx(async (db) => {
    await db.run(`DELETE FROM offres_emploi WHERE company_id = ?`, [companyId]);

    for (const offre of list) {
      await db.run(INSERT_OFFRE_WITH_ID, {
        id: offre.id,
        companyId,
        reference: offre.reference,
        titrePoste: offre.titrePoste,
        departement: offre.departement || null,
        typeContrat: offre.typeContrat || "CDI",
        pays: offre.pays || null,
        ville: offre.ville || null,
        lieu: offre.lieu || offre.ville || null,
        teletravail: offre.teletravail || "Non",
        nbCandidats: Number(offre.nbCandidats ?? 0),
        statut: offre.statut || "Actif",
        responsableRecrutement: offre.responsableRecrutement || null,
        dateCreation: offre.dateCreation || null,
        dateCreationLabel: offre.dateCreationLabel || null,
        datePublication: offre.datePublication || null,
        datePublicationLabel: offre.datePublicationLabel || null,
        dateExpiration: offre.dateExpiration || null,
        dateExpirationLabel: offre.dateExpirationLabel || null,
        missions: offre.missions || null,
        description: offre.description || null,
        competences: offre.competences || null,
        avantages: offre.avantages || null,
        exigences: offre.exigences || null,
      });
    }
  });

  return listOffres(companyId);
}
