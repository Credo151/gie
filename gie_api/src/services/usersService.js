import bcrypt from "bcryptjs";
import { generateTemporaryPassword } from "../utils/password.js";

/*
 * Les fonctions de ce module reçoivent le client de l'appelant (`db`, issu de
 * `tx()`) pour s'exécuter dans sa transaction.
 */

function findUserByEmail(db, email, companyId = null) {
  if (companyId != null) {
    return db.one(
      "SELECT id FROM users WHERE lower(email) = lower(?) AND company_id = ?",
      [email.trim(), companyId],
    );
  }
  return db.one("SELECT id FROM users WHERE lower(email) = lower(?)", [
    email.trim(),
  ]);
}

function findUserByUsername(db, username, companyId = null) {
  if (companyId != null) {
    return db.one("SELECT id FROM users WHERE username = ? AND company_id = ?", [
      username,
      companyId,
    ]);
  }
  return db.one("SELECT id FROM users WHERE username = ?", [username]);
}

async function buildUniqueUsername(db, email, employeId, companyId) {
  const localPart = email.split("@")[0] || "";
  const base =
    localPart.replace(/[^a-z0-9._-]/gi, "").toLowerCase().slice(0, 40) ||
    `emp${employeId}`;

  let candidate = base;
  let suffix = 1;

  while (await findUserByUsername(db, candidate, companyId)) {
    candidate = `${base}${suffix}`;
    suffix += 1;
  }

  return candidate;
}

/**
 * Crée le compte portail d'un employé (rôle employee).
 * @returns {Promise<{ email: string, username: string, temporaryPassword: string }>}
 */
export async function createEmployeeUserAccount(db, { employeId, email, fullName, companyId }) {
  const normalizedEmail = email.trim().toLowerCase();

  if (!normalizedEmail) {
    const err = new Error("L'email est requis pour créer le compte portail");
    err.status = 400;
    throw err;
  }

  if (await findUserByEmail(db, normalizedEmail)) {
    const err = new Error("Un compte existe déjà avec cet email");
    err.status = 409;
    throw err;
  }

  const temporaryPassword = generateTemporaryPassword();
  // Synchrone : la version async céderait la main pendant la transaction SQLite.
  const passwordHash = bcrypt.hashSync(temporaryPassword, 10);
  const username = await buildUniqueUsername(db, normalizedEmail, employeId, companyId);

  const inserted = await db.run(
    `
    INSERT INTO users (username, email, password_hash, role, employee_id, company_id, full_name, must_change_password)
    VALUES (?, ?, ?, 'employee', ?, ?, ?, 1)
  `,
    [username, normalizedEmail, passwordHash, employeId, companyId, fullName],
  );

  return {
    id: inserted.id,
    email: normalizedEmail,
    username,
    temporaryPassword,
    tokenVersion: 0,
  };
}

function getEmployeeUser(db, employeId, companyId) {
  return db.one(
    `SELECT id, email, full_name AS "fullName" FROM users
     WHERE employee_id = ? AND company_id = ? AND role = 'employee'`,
    [Number(employeId), Number(companyId)],
  );
}

/**
 * Met à jour le compte portail lié à un employé (email, nom).
 */
export async function syncEmployeeUserAccount(db, { employeId, email, fullName, companyId }) {
  const user = await getEmployeeUser(db, employeId, companyId);
  if (!user) return null;

  const normalizedEmail = email?.trim().toLowerCase();
  const nextName = fullName?.trim() || user.fullName;

  if (normalizedEmail && normalizedEmail !== user.email.toLowerCase()) {
    // Unicité globale : la connexion se fait uniquement par e-mail.
    const conflict = await findUserByEmail(db, normalizedEmail);
    if (conflict && conflict.id !== user.id) {
      const err = new Error("Un compte existe déjà avec cet email");
      err.status = 409;
      throw err;
    }
    await db.run(
      `UPDATE users SET email = ?, full_name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [normalizedEmail, nextName, user.id],
    );
    return { email: normalizedEmail, fullName: nextName };
  }

  if (nextName && nextName !== user.fullName) {
    await db.run(
      `UPDATE users SET full_name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [nextName, user.id],
    );
  }

  return { email: user.email, fullName: nextName };
}

export async function deleteEmployeeUserAccount(db, employeId, companyId) {
  await db.run(
    `DELETE FROM users WHERE employee_id = ? AND company_id = ? AND role = 'employee'`,
    [Number(employeId), Number(companyId)],
  );
}
