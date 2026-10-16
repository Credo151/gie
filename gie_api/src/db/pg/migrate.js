import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "migrations");
// Verrou consultatif : deux instances de l'API ne migrent jamais en même temps.
const MIGRATION_LOCK_KEY = 4712026;

/** Fichiers `NNN_nom.sql`, dans l'ordre. Une migration appliquée ne doit plus être modifiée. */
export function listMigrations() {
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((name) => /^\d{3}_[\w-]+\.sql$/.test(name))
    .sort()
    .map((name) => ({ version: name.replace(/\.sql$/, ""), file: path.join(MIGRATIONS_DIR, name) }));
}

/**
 * Applique les migrations manquantes, chacune dans sa transaction.
 * @returns {Promise<string[]>} versions appliquées pendant cet appel
 */
export async function migratePg(connectionString, { log = () => {} } = {}) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query("SET TIME ZONE 'UTC'");
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK_KEY]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMP(0) NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
      )
    `);
    const { rows } = await client.query("SELECT version FROM schema_migrations");
    const done = new Set(rows.map((row) => row.version));

    const applied = [];
    for (const migration of listMigrations()) {
      if (done.has(migration.version)) continue;
      const sql = fs.readFileSync(migration.file, "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [
          migration.version,
        ]);
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        err.message = `Migration ${migration.version} : ${err.message}`;
        throw err;
      }
      applied.push(migration.version);
      log(`Migration appliquée : ${migration.version}`);
    }
    return applied;
  } finally {
    await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK_KEY]).catch(() => {});
    await client.end();
  }
}
