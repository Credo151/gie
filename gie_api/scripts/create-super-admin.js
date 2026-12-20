/**
 * Bootstrap non destructif du premier compte super-admin GIE.
 *
 * Contrairement à `seed.js`, ce script :
 * - ne supprime et ne modifie AUCUNE donnée existante (entreprises, utilisateurs, RH, factures…) ;
 * - peut être exécuté sans risque sur une base de production neuve (SQLite ou PostgreSQL) ;
 * - s'arrête immédiatement sans rien toucher si un compte `super_admin` existe déjà.
 *
 * Variables d'environnement :
 * - `SUPER_ADMIN_PASSWORD` (ou `SEED_SUPER_ADMIN_PASSWORD`) : obligatoire si aucun super-admin n'existe
 * - `SUPER_ADMIN_EMAIL`     (optionnel, défaut : `admin.gie@k-polygone.fr`)
 * - `SUPER_ADMIN_USERNAME`  (optionnel, défaut : `admin.gie`)
 * - `SUPER_ADMIN_FULL_NAME` (optionnel, défaut : `Super Administrateur GIE`)
 *
 * Usage :
 *   SUPER_ADMIN_PASSWORD="…" npm run create-super-admin
 */
import path from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";
import { config } from "../src/config.js";
import { closeDb, initDb, one, tx } from "../src/db/client.js";
import {
  ACCESS_WRITE,
  PLATFORM_ADMIN_MODULE_KEYS,
  SUPER_ADMIN,
} from "../src/constants/roles.js";
import { checkPasswordStrength, PASSWORD_MIN_LENGTH } from "../src/utils/password.js";

const DEFAULT_EMAIL = "admin.gie@k-polygone.fr";
const DEFAULT_USERNAME = "admin.gie";
const DEFAULT_FULL_NAME = "Super Administrateur GIE";

function resolveBootstrapConfig(env = process.env) {
  const email = String(env.SUPER_ADMIN_EMAIL || DEFAULT_EMAIL).trim().toLowerCase();
  const username = String(env.SUPER_ADMIN_USERNAME || DEFAULT_USERNAME).trim();
  const fullName = String(env.SUPER_ADMIN_FULL_NAME || DEFAULT_FULL_NAME).trim();
  const password = String(
    env.SUPER_ADMIN_PASSWORD || env.SEED_SUPER_ADMIN_PASSWORD || "",
  ).trim();

  if (!email || !email.includes("@")) {
    throw new Error("SUPER_ADMIN_EMAIL invalide.");
  }
  if (!username) {
    throw new Error("SUPER_ADMIN_USERNAME invalide.");
  }
  if (!fullName) {
    throw new Error("SUPER_ADMIN_FULL_NAME invalide.");
  }
  return { email, username, fullName, password };
}

function validatePassword(password, { username, email, isProduction }) {
  if (!password) {
    throw new Error(
      "Mot de passe manquant : définissez SUPER_ADMIN_PASSWORD (ou SEED_SUPER_ADMIN_PASSWORD) " +
        "pour créer le premier compte super-admin.",
    );
  }
  if (isProduction) {
    const issue = checkPasswordStrength(password, { username, email });
    if (issue) {
      throw new Error(`SUPER_ADMIN_PASSWORD trop faible pour la production : ${issue}`);
    }
  } else if (password.length < PASSWORD_MIN_LENGTH) {
    throw new Error(
      `SUPER_ADMIN_PASSWORD doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères.`,
    );
  }
}

export async function ensureInitialSuperAdmin({ init = true } = {}) {
  if (init) await initDb();

  const existing = await one(
    `SELECT id, username, email, full_name AS "fullName"
     FROM users
     WHERE role = ?
     ORDER BY id ASC
     LIMIT 1`,
    [SUPER_ADMIN],
  );

  if (existing) {
    console.log(
      `Super-admin déjà présent (id=${existing.id}, email=${existing.email}) — aucune modification effectuée.`,
    );
    return { created: false, user: existing };
  }

  const { email, username, fullName, password } = resolveBootstrapConfig();
  validatePassword(password, {
    username,
    email,
    isProduction: config.isProduction,
  });

  const conflict = await one(
    `SELECT id, email, username FROM users WHERE lower(email) = lower(?) OR lower(username) = lower(?) LIMIT 1`,
    [email, username],
  );
  if (conflict) {
    throw new Error(
      `Impossible de créer le super-admin : un utilisateur existe déjà avec l'identifiant ou l'e-mail (${conflict.email} / ${conflict.username}).`,
    );
  }

  const passwordHash = bcrypt.hashSync(password, 10);

  const created = await tx(async (db) => {
    const { id } = await db.run(
      `INSERT INTO users (username, email, password_hash, role, employee_id, company_id, full_name, status, must_change_password)
       VALUES (?, ?, ?, ?, NULL, NULL, ?, 'active', 0)`,
      [username, email, passwordHash, SUPER_ADMIN, fullName],
    );

    for (const moduleKey of PLATFORM_ADMIN_MODULE_KEYS) {
      await db.run(
        `INSERT INTO platform_user_permissions (user_id, module_key, access_level)
         VALUES (?, ?, ?)`,
        [id, moduleKey, ACCESS_WRITE],
      );
    }

    return db.one(
      `SELECT id, username, email, full_name AS "fullName" FROM users WHERE id = ?`,
      [id],
    );
  });

  console.log(`Super-admin créé : ${created.email} (username: ${created.username}, id: ${created.id})`);
  return { created: true, user: created };
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  try {
    await ensureInitialSuperAdmin();
  } finally {
    await closeDb();
  }
}
