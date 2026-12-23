import { nomDossierDepartement, rangerContratsEmploye } from "./documentsService.js";
import { mapEmployeRow } from "../db.js";
import { many, one, run, tx } from "../db/client.js";
import { sendEmployeeCredentialsEmail } from "./mailService.js";
import {
  createEmployeeUserAccount,
  deleteEmployeeUserAccount,
  syncEmployeeUserAccount,
} from "./usersService.js";
import { reserveNextMatricule } from "./companySettingsService.js";
import { assertCanAddBillableEmployees, recordHeadcount } from "./headcountService.js";
import { logActivity } from "./activityService.js";
import { checkQuotaAlert } from "./quotaAlertService.js";
import { isBillableStatut } from "../domain/headcount.js";
import { sanitizeFileName, validateDocumentSource } from "../utils/fileUpload.js";

const EMPLOYE_DOCUMENT_KEYS = ["contrat", "identite", "diplomes", "certificatMedical"];

function normalizeEmployeDocument(value) {
  if (value == null || value === "") return null;
  if (typeof value === "string") {
    const name = sanitizeFileName(value);
    return name ? { name, type: "", size: 0, url: "" } : null;
  }
  if (typeof value !== "object") return null;

  const name = sanitizeFileName(value.name) || "document";
  const source = String(value.dataUrl || value.url || "").trim();
  if (!source) return { name, type: "", size: 0, url: "" };

  const { url, mimeType, size } = validateDocumentSource(source, {
    declaredType: value.type || undefined,
    fileName: name,
  });
  return { name, type: mimeType, size: size ?? (Number(value.size) || 0), url };
}

/** Contrôle les pièces jointes du dossier d'embauche (format, taille, lien). */
function normalizeEmployeDocuments(formData) {
  if (!formData?.documents || typeof formData.documents !== "object") {
    return formData;
  }
  const documents = { ...formData.documents };
  for (const key of EMPLOYE_DOCUMENT_KEYS) {
    if (key in documents) {
      documents[key] = normalizeEmployeDocument(documents[key]);
    }
  }
  return { ...formData, documents };
}

function employeBaseQuery() {
  return `SELECT * FROM employes WHERE deleted_at IS NULL`;
}

export async function listEmployes(companyId) {
  const rows = await many(
    `${employeBaseQuery()} AND company_id = ?
     ORDER BY created_at DESC, id DESC`,
    [companyId],
  );
  return rows.map(mapEmployeRow);
}

export async function getEmployeById(id, companyId, db = { one }) {
  const row = await db.one(
    `${employeBaseQuery()} AND id = ? AND company_id = ?`,
    [Number(id), companyId],
  );
  return mapEmployeRow(row);
}

function getEmployeRowRaw(id, companyId) {
  return one(
    `SELECT * FROM employes WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [Number(id), companyId],
  );
}

function mergeFormData(existingFormData, incomingFormData, matricule) {
  if (!incomingFormData) return existingFormData;

  const merged = {
    ...(existingFormData || {}),
    ...incomingFormData,
    personnel: {
      ...(existingFormData?.personnel || {}),
      ...(incomingFormData.personnel || {}),
    },
        professionnel: {
          ...(existingFormData?.professionnel || {}),
          ...(incomingFormData.professionnel || {}),
          matricule,
        },
        academique: {
          ...(existingFormData?.academique || {}),
          ...(incomingFormData.academique || {}),
        },
        financier: {
      ...(existingFormData?.financier || {}),
      ...(incomingFormData.financier || {}),
    },
    documents: {
      ...(existingFormData?.documents || {}),
      ...(incomingFormData.documents || {}),
    },
  };

  return merged;
}

function resolveEmployeFields(existing, payload) {
  const existingForm = existing.formData || null;
  const incomingForm = normalizeEmployeDocuments(payload.formData || null);
  const matricule = existing.matricule;

  const formData = incomingForm
    ? mergeFormData(existingForm, incomingForm, matricule)
    : existingForm;

  const pro = formData?.professionnel || {};

  return {
    fullName:
      String(payload.fullName || existing.fullName || "").trim() ||
      existing.fullName,
    poste: payload.poste ?? pro.poste ?? existing.poste ?? null,
    departement:
      payload.departement ?? pro.departement ?? existing.departement ?? null,
    contrat: payload.contrat ?? pro.typeContrat ?? existing.contrat ?? null,
    statut:
      payload.statut ?? pro.statutInitial ?? existing.statut ?? "Actif",
    avatarUrl:
      payload.avatarUrl !== undefined ? payload.avatarUrl : existing.avatarUrl,
    formData,
  };
}

export async function updateEmploye(id, companyId, payload) {
  const employeId = Number(id);
  const existingMapped = await getEmployeById(employeId, companyId);

  if (!existingMapped) {
    const err = new Error("Employé introuvable");
    err.status = 404;
    throw err;
  }

  const fields = resolveEmployeFields(existingMapped, payload || {});
  const departementAvant = nomDossierDepartement(existingMapped.departement);
  const departementApres = nomDossierDepartement(fields.departement);

  if (!fields.fullName) {
    const err = new Error("Le nom complet est requis");
    err.status = 400;
    throw err;
  }

  if (fields.formData) {
    fields.formData = {
      ...fields.formData,
      professionnel: {
        ...(fields.formData.professionnel || {}),
        matricule: existingMapped.matricule,
        poste: fields.poste,
        departement: fields.departement,
        typeContrat: fields.contrat,
        statutInitial: fields.statut,
      },
    };
  }

  const email = fields.formData?.personnel?.email?.trim();
  const becomesBillable =
    !isBillableStatut(existingMapped.statut) && isBillableStatut(fields.statut);
  const billableChanged =
    isBillableStatut(existingMapped.statut) !== isBillableStatut(fields.statut);

  await tx(async (db) => {
    if (becomesBillable) {
      await assertCanAddBillableEmployees(db, companyId, 1);
    }
    await db.run(
      `
      UPDATE employes SET
        full_name = @fullName,
        poste = @poste,
        departement = @departement,
        contrat = @contrat,
        statut = @statut,
        avatar_url = @avatarUrl,
        form_data = @formData,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = @id AND company_id = @companyId AND deleted_at IS NULL
    `,
      {
        id: employeId,
        companyId,
        fullName: fields.fullName,
        poste: fields.poste,
        departement: fields.departement,
        contrat: fields.contrat,
        statut: fields.statut,
        avatarUrl: fields.avatarUrl ?? null,
        formData: fields.formData ? JSON.stringify(fields.formData) : null,
      },
    );

    if (email) {
      await syncEmployeeUserAccount(db, {
        employeId,
        email,
        fullName: fields.fullName,
        companyId,
      });
    } else if (fields.fullName !== existingMapped.fullName) {
      await syncEmployeeUserAccount(db, {
        employeId,
        fullName: fields.fullName,
        companyId,
      });
    }

    if (billableChanged) {
      await recordHeadcount(companyId, db);
    }
  });

  if (becomesBillable) {
    await checkQuotaAlert(companyId);
  }

  if (departementAvant !== departementApres) {
    await rangerContratsEmploye(companyId, employeId);
  }
  return getEmployeById(employeId, companyId);
}

/**
 * Met à jour le statut employé selon les congés validés en cours.
 * Ne modifie pas un employé « Inactif » (décision RH manuelle).
 */
export async function syncEmployeStatutFromConges(companyId, employeId) {
  const empId = Number(employeId);
  const today = new Date().toISOString().slice(0, 10);

  const empRow = await one(
    `SELECT id, statut, form_data FROM employes
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [empId, companyId],
  );

  if (!empRow || empRow.statut === "Inactif") return;

  const onLeave = await one(
    `SELECT 1 FROM conges
     WHERE company_id = ? AND employe_id = ? AND statut = 'Validé'
       AND date_debut <= ? AND date_fin >= ?
     LIMIT 1`,
    [companyId, empId, today, today],
  );

  const newStatut = onLeave
    ? "En congé"
    : empRow.statut === "En congé"
      ? "Actif"
      : empRow.statut;

  if (newStatut === empRow.statut) return;

  let formData = null;
  if (empRow.form_data) {
    try {
      formData = JSON.parse(empRow.form_data);
    } catch {
      formData = null;
    }
  }
  if (formData?.professionnel) {
    formData.professionnel.statutInitial = newStatut;
  }

  await run(
    `UPDATE employes
     SET statut = ?, form_data = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [
      newStatut,
      formData ? JSON.stringify(formData) : empRow.form_data,
      empId,
      companyId,
    ],
  );
}

export async function deleteEmploye(id, companyId) {
  const employeId = Number(id);
  const existing = await getEmployeRowRaw(employeId, companyId);

  if (!existing) {
    const err = new Error("Employé introuvable");
    err.status = 404;
    throw err;
  }

  await tx(async (db) => {
    await db.run(
      `UPDATE employes SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND company_id = ?`,
      [employeId, companyId],
    );

    await deleteEmployeeUserAccount(db, employeId, companyId);
    await recordHeadcount(companyId, db);
  });

  return { id: employeId, deleted: true };
}

export async function createEmploye(companyId, payload) {
  const email = payload.formData?.personnel?.email?.trim();

  if (!email) {
    const err = new Error(
      "L'email est requis pour créer le compte portail de l'employé",
    );
    err.status = 400;
    throw err;
  }

  const normalizedFormData = payload.formData
    ? normalizeEmployeDocuments({ ...payload.formData })
    : null;

  const { employe, accountCredentials, quota } = await tx(async (db) => {
    const quotaWarning = await assertCanAddBillableEmployees(db, companyId, 1);
    const matricule = await reserveNextMatricule(db, companyId);

    const formData = normalizedFormData
      ? {
          ...normalizedFormData,
          professionnel: {
            ...(normalizedFormData.professionnel || {}),
            matricule,
            statutInitial: "Actif",
          },
        }
      : null;

    const { id } = await db.run(
      `
      INSERT INTO employes (
        company_id, matricule, full_name, poste, departement, contrat, statut, avatar_url, form_data
      ) VALUES (
        @companyId, @matricule, @fullName, @poste, @departement, @contrat, @statut, @avatarUrl, @formData
      )
    `,
      {
        companyId,
        matricule,
        fullName: payload.fullName,
        poste: payload.poste || null,
        departement: payload.departement || null,
        contrat: payload.contrat || null,
        statut: "Actif",
        avatarUrl: payload.avatarUrl ?? null,
        formData: formData ? JSON.stringify(formData) : null,
      },
    );

    const accountCredentials = await createEmployeeUserAccount(db, {
      employeId: id,
      email,
      fullName: payload.fullName,
      companyId,
    });
    await recordHeadcount(companyId, db);

    return {
      employe: await getEmployeById(id, companyId, db),
      accountCredentials,
      quota: quotaWarning,
    };
  });

  if (quota) {
    await logActivity({
      type: "employee_quota_tolerance",
      label: "Quota d'employés dépassé (tolérance)",
      detail: `Entreprise #${companyId} : ${quota.count} employés pour ${quota.quota} prévus`,
    });
  }
  await checkQuotaAlert(companyId);

  const mailResult = await sendEmployeeCredentialsEmail({
    to: accountCredentials.email,
    fullName: payload.fullName,
    username: accountCredentials.username,
    temporaryPassword: accountCredentials.temporaryPassword,
    userId: accountCredentials.id,
    tokenVersion: accountCredentials.tokenVersion ?? 0,
  });

  return {
    employe,
    account: {
      email: accountCredentials.email,
      username: accountCredentials.username,
      // Renvoyé à l'admin seulement si l'e-mail n'est pas parti (transmission manuelle).
      ...(mailResult.sent
        ? {}
        : { temporaryPassword: accountCredentials.temporaryPassword }),
      emailSent: mailResult.sent,
      emailSimulated: Boolean(mailResult.simulated),
      emailError: mailResult.error || null,
    },
    quota,
  };
}

/**
 * Applique un changement d'e-mail déjà validé (mot de passe vérifié, adresse
 * confirmée par lien) sur la fiche RH et le compte de connexion de l'employé.
 * Le compte `users` lui-même (token_version, journal) est géré par l'appelant,
 * dans la transaction `db` fournie.
 */
export async function applyEmployeeEmailChange(db, { companyId, employeId, email }) {
  const empId = Number(employeId);
  const row = await db.one(
    `SELECT id, form_data AS "formData" FROM employes
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [empId, companyId],
  );
  if (!row) return false;

  let formData = {};
  try {
    const parsed =
      typeof row.formData === "string" ? JSON.parse(row.formData) : row.formData;
    if (parsed && typeof parsed === "object") formData = parsed;
  } catch {
    formData = {};
  }
  formData.personnel = { ...(formData.personnel || {}), email };

  await db.run(
    `UPDATE employes
     SET form_data = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [JSON.stringify(formData), empId, companyId],
  );
  return true;
}
