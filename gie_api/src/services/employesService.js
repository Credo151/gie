import bcrypt from "bcryptjs";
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
import { sanitizeFileName, validateDocumentSource } from "../utils/fileUpload.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

  await tx(async (db) => {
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
  });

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

  const { employe, accountCredentials } = await tx(async (db) => {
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

    return {
      employe: await getEmployeById(id, companyId, db),
      accountCredentials,
    };
  });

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
  };
}

/**
 * Portail employé : change l'e-mail de la fiche + du compte de connexion.
 * Exige le mot de passe actuel. Invalide les autres sessions (token_version).
 */
export async function changeOwnEmail(
  companyId,
  employeId,
  { currentPassword, newEmail, confirmEmail },
) {
  const empId = Number(employeId);
  const existing = await getEmployeById(empId, companyId);
  if (!existing) {
    const err = new Error("Fiche employé introuvable");
    err.status = 404;
    throw err;
  }

  const nextEmail = String(newEmail || "").trim().toLowerCase();
  const confirm = String(confirmEmail || "").trim().toLowerCase();
  if (!nextEmail || !confirm || !currentPassword) {
    const err = new Error("Tous les champs sont requis");
    err.status = 400;
    throw err;
  }
  if (!EMAIL_PATTERN.test(nextEmail)) {
    const err = new Error("L'adresse e-mail est invalide");
    err.status = 400;
    throw err;
  }
  if (nextEmail !== confirm) {
    const err = new Error("La confirmation ne correspond pas au nouvel e-mail");
    err.status = 400;
    throw err;
  }

  const user = await one(
    `SELECT id, email, password_hash AS "passwordHash", full_name AS "fullName"
     FROM users
     WHERE employee_id = ? AND company_id = ? AND role = 'employee'`,
    [empId, companyId],
  );
  if (!user) {
    const err = new Error("Compte de connexion introuvable");
    err.status = 404;
    throw err;
  }

  if (!bcrypt.compareSync(String(currentPassword), user.passwordHash)) {
    const err = new Error("Le mot de passe actuel est incorrect");
    err.status = 400;
    err.code = "INVALID_CURRENT_PASSWORD";
    throw err;
  }

  if (nextEmail === String(user.email || "").trim().toLowerCase()) {
    const err = new Error("Le nouvel e-mail doit être différent de l'actuel");
    err.status = 400;
    throw err;
  }

  const taken = await one(
    `SELECT id FROM users WHERE lower(email) = ? AND id <> ?`,
    [nextEmail, user.id],
  );
  if (taken) {
    const err = new Error("Un compte existe déjà avec cet e-mail");
    err.status = 409;
    throw err;
  }

  const formData = {
    ...(existing.formData && typeof existing.formData === "object"
      ? existing.formData
      : {}),
  };
  formData.personnel = {
    ...(formData.personnel || {}),
    email: nextEmail,
  };

  await tx(async (db) => {
    await db.run(
      `UPDATE employes
       SET form_data = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
      [JSON.stringify(formData), empId, companyId],
    );

    await syncEmployeeUserAccount(db, {
      employeId: empId,
      email: nextEmail,
      fullName: existing.fullName,
      companyId,
    });

    // Autres sessions invalidées ; la session courante devra être renouvelée côté client.
    await db.run(
      `UPDATE users
       SET token_version = COALESCE(token_version, 0) + 1,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [user.id],
    );
  });

  return getEmployeById(empId, companyId);
}
