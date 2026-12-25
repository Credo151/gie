/**
 * Schéma PostgreSQL : migrations idempotentes, parité avec SQLite, contraintes.
 * Crée puis supprime une base jetable. Nécessite un serveur PostgreSQL :
 *   PG_TEST_ADMIN_URL=postgres://user:pass@localhost:5432/postgres npm run test:pg
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import pg from "pg";

const adminUrl = process.env.PG_TEST_ADMIN_URL || "postgres://localhost:5432/postgres";
const testDbName = `gie_schema_test_${process.pid}`;
const testDbUrl = (() => {
  const url = new URL(adminUrl);
  url.pathname = `/${testDbName}`;
  return url.toString();
})();

const sqliteDir = fs.mkdtempSync(path.join(os.tmpdir(), "gie-schema-"));
process.env.DATABASE_PATH = path.join(sqliteDir, "schema.sqlite");

const TECHNICAL_TIMESTAMPS = new Set([
  "created_at",
  "updated_at",
  "deleted_at",
  "reviewed_at",
  "password_changed_at",
  "moved_at",
]);
const DATETIME_TEXT = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

let admin;
let client;
let migratePg;

async function expectPgError(code, promise) {
  await assert.rejects(promise, (err) => err.code === code);
}

before(async () => {
  admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${testDbName}`);
  await admin.query(`CREATE DATABASE ${testDbName}`);
  ({ migratePg } = await import("../src/db/pg/migrate.js"));
});

after(async () => {
  await client?.end();
  await admin?.query(`DROP DATABASE IF EXISTS ${testDbName}`);
  await admin?.end();
  fs.rmSync(sqliteDir, { recursive: true, force: true });
});

test("migrations : application puis seconde passe sans effet", async () => {
  const first = await migratePg(testDbUrl);
  assert.ok(first.includes("001_schema"));
  assert.deepEqual(await migratePg(testDbUrl), []);

  client = new pg.Client({ connectionString: testDbUrl, options: "-c TimeZone=UTC" });
  await client.connect();
  const { rows } = await client.query("SELECT version FROM schema_migrations ORDER BY version");
  assert.deepEqual(
    rows.map((row) => row.version),
    first,
  );
});

test("parité : mêmes tables, colonnes, types et NOT NULL que SQLite", async () => {
  const { getDb } = await import("../src/db.js");
  const sqlite = getDb();
  const tables = sqlite
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all()
    .map((row) => row.name);

  const { rows: pgColumns } = await client.query(`
    SELECT table_name, column_name, data_type, is_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name <> 'schema_migrations'
  `);
  const pgTables = new Map();
  for (const col of pgColumns) {
    if (!pgTables.has(col.table_name)) pgTables.set(col.table_name, new Map());
    pgTables.get(col.table_name).set(col.column_name, col);
  }

  assert.deepEqual([...pgTables.keys()].sort(), tables);

  const expectedType = (sqliteType, column) => {
    const type = sqliteType.toUpperCase();
    if (type === "INTEGER") return "integer";
    if (type === "REAL") return "double precision";
    if (type === "TEXT" && TECHNICAL_TIMESTAMPS.has(column)) return "timestamp without time zone";
    if (type === "TEXT") return "text";
    return `type SQLite inattendu : ${sqliteType}`;
  };

  for (const table of tables) {
    const sqliteColumns = sqlite.prepare(`PRAGMA table_info(${table})`).all();
    const pgTable = pgTables.get(table);
    assert.deepEqual(
      [...pgTable.keys()].sort(),
      sqliteColumns.map((col) => col.name).sort(),
      `colonnes de ${table}`,
    );
    for (const col of sqliteColumns) {
      const pgCol = pgTable.get(col.name);
      assert.equal(pgCol.data_type, expectedType(col.type, col.name), `type de ${table}.${col.name}`);
      const sqliteNotNull = col.notnull === 1 || col.pk > 0;
      assert.equal(pgCol.is_nullable === "NO", sqliteNotNull, `NOT NULL de ${table}.${col.name}`);
    }
  }
});

test("dates techniques : UTC, format SQLite « AAAA-MM-JJ HH:MM:SS »", async () => {
  const {
    rows: [company],
  } = await client.query(
    "INSERT INTO companies (name, slug) VALUES ('Test', 'schema-test') RETURNING id, created_at::text AS created",
  );
  assert.match(company.created, DATETIME_TEXT);

  const {
    rows: [updated],
  } = await client.query(
    "UPDATE companies SET updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING updated_at::text AS updated, (now() AT TIME ZONE 'utc')::timestamp(0)::text AS utc_now",
    [company.id],
  );
  assert.match(updated.updated, DATETIME_TEXT);
  const drift = Math.abs(new Date(`${updated.updated}Z`) - new Date(`${updated.utc_now}Z`));
  assert.ok(drift <= 2000, "CURRENT_TIMESTAMP doit être en UTC (session TimeZone=UTC)");
});

test("identifiants : id explicite accepté (seed), auto-incrément sinon", async () => {
  await client.query("INSERT INTO companies (id, name, slug) VALUES (500, 'Explicite', 'schema-explicit')");
  const {
    rows: [auto],
  } = await client.query("INSERT INTO companies (name, slug) VALUES ('Auto', 'schema-auto') RETURNING id");
  assert.ok(Number.isInteger(auto.id) && auto.id > 0);
});

test("contraintes : platform_settings, pay_token, factures reçues, clés étrangères", async () => {
  const { rows: settings } = await client.query("SELECT id, default_modules FROM platform_settings");
  assert.equal(settings.length, 1);
  assert.deepEqual(JSON.parse(settings[0].default_modules), ["rh", "crm", "factures", "produits", "projets"]);
  await expectPgError("23514", client.query("INSERT INTO platform_settings (id) VALUES (2)"));

  const {
    rows: [{ id: companyId }],
  } = await client.query("SELECT id FROM companies WHERE slug = 'schema-test'");

  const insertFacture = (payToken) =>
    client.query("INSERT INTO factures (company_id, nom, facture, pay_token) VALUES ($1, 'F', '#1', $2)", [
      companyId,
      payToken,
    ]);
  await insertFacture(null);
  await insertFacture(null);
  await insertFacture("pay-unique-token-0001");
  await expectPgError("23505", insertFacture("pay-unique-token-0001"));

  const insertRecue = (emetteur, numero) =>
    client.query(
      "INSERT INTO factures_recues (company_id, date, emetteur, numero, devise) VALUES ($1, '2026-10-01', $2, $3, 'XOF') RETURNING id",
      [companyId, emetteur, numero],
    );
  const {
    rows: [recue],
  } = await insertRecue("ACME", "F-1");
  await expectPgError("23505", insertRecue("acme", "f-1"));
  await client.query("UPDATE factures_recues SET deleted_at = CURRENT_TIMESTAMP WHERE id = $1", [recue.id]);
  await insertRecue("acme", "f-1");

  await expectPgError(
    "23503",
    client.query("INSERT INTO factures (company_id, nom, facture) VALUES (999999, 'F', '#X')"),
  );
});
