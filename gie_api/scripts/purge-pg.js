/**
 * Purge totale du schéma public Postgres (sauf schema_migrations),
 * puis laisse l'appelant reseeder via demo:reset / seed.
 *
 * Usage: node scripts/purge-pg.js
 */
import "dotenv/config";
import pg from "pg";
import { assertDestructiveSeedAllowed } from "../src/utils/destructiveSeedGuard.js";

assertDestructiveSeedAllowed("purge-pg");

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL manquant");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url });
await client.connect();

try {
  await client.query("SET TIME ZONE 'UTC'");
  const { rows } = await client.query(`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename <> 'schema_migrations'
    ORDER BY tablename
  `);

  if (!rows.length) {
    console.log("Aucune table à purger.");
    process.exit(0);
  }

  const list = rows.map((r) => `"${r.tablename}"`).join(", ");
  console.log(`Purge de ${rows.length} table(s)…`);
  await client.query(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
  console.log("BDD purifiée (schéma conservé, schema_migrations intact).");
} finally {
  await client.end();
}
