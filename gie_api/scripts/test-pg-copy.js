/**
 * Copie SQLite → PostgreSQL (src/db/pg/copyFromSqlite.js), sur des bases jetables.
 *   PG_TEST_ADMIN_URL=postgres://user:pass@localhost:5432/postgres npm run test:pg
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import Database from "better-sqlite3";
import pg from "pg";

const adminUrl = process.env.PG_TEST_ADMIN_URL || "postgres://localhost:5432/postgres";
const testDbName = `gie_copy_test_${process.pid}`;
const targetUrl = (() => {
  const url = new URL(adminUrl);
  url.pathname = `/${testDbName}`;
  return url.toString();
})();

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gie-copy-"));
const sourcePath = path.join(dir, "source.sqlite");
process.env.DATABASE_PATH = sourcePath;
process.env.DATABASE_URL = "";

const { getDb } = await import("../src/db.js");
const { copySqliteToPg } = await import("../src/db/pg/copyFromSqlite.js");
const { pgTypes } = await import("../src/db/pg/driver.js");

const admin = new pg.Client({ connectionString: adminUrl });
let target;

function seedSource() {
  const db = getDb();
  db.exec(`
    INSERT INTO companies (id, name, slug, company_type) VALUES
      (5, 'Société Ébène', 'ebene', 'holding'),
      (12, 'L''Atelier "Ouest"', 'atelier', 'subsidiary');
    UPDATE companies SET parent_id = 5 WHERE id = 12;
    INSERT INTO companies (id, name, slug) VALUES (20, 'Supprimée', 'supprimee');
    DELETE FROM companies WHERE id = 20;
    INSERT INTO company_modules (company_id, module_key, enabled) VALUES (5, 'rh', 1), (5, 'factures', 0);
    INSERT INTO users (id, username, email, password_hash, role, full_name, company_id)
      VALUES (40, 'awa', 'awa@ebene.ci', 'hash', 'company_admin', 'Awa Koné', 5);
    INSERT INTO factures (id, company_id, nom, facture, total, pay_token, paiement_json)
      VALUES (7, 5, 'Prestation « été »', '#1001', '1 180 FCFA', 'pay-abcdefghijklmnop', '{"payToken":"pay-abcdefghijklmnop"}');
    INSERT INTO facture_lignes (facture_id, company_id, nom, quantite, prix_unitaire) VALUES (7, 5, 'Conseil', '2', '500');
    INSERT INTO factures_recues (company_id, date, emetteur, numero, montant_ttc, montant_tva, devise)
      VALUES (5, '2026-10-01', 'ACME', 'F-1', 1234.56, 188.32, 'XOF');
    INSERT INTO activity_logs (type, label, created_at) VALUES ('test', 'Ligne datée', '2026-01-02 03:04:05');
    UPDATE platform_settings SET platform_name = 'GIE Source', kppay_json = '{"statut":"Actif"}' WHERE id = 1;
  `);
  db.pragma("wal_checkpoint(TRUNCATE)");
}

const count = async (table) => (await target.query(`SELECT COUNT(*)::int AS n FROM ${table}`)).rows[0].n;

before(async () => {
  seedSource();
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${testDbName}`);
  await admin.query(`CREATE DATABASE ${testDbName}`);
  target = new pg.Client({ connectionString: targetUrl, types: pgTypes });
  await target.connect();
});

after(async () => {
  await target?.end();
  await admin.query(`DROP DATABASE IF EXISTS ${testDbName}`);
  await admin.end();
  fs.rmSync(dir, { recursive: true, force: true });
});

test("essai (dryRun) : tout est copié et vérifié, puis rien n'est conservé", async () => {
  const result = await copySqliteToPg({ sqlitePath: sourcePath, connectionString: targetUrl, dryRun: true });
  assert.equal(result.committed, false);
  assert.equal(result.tables.find((t) => t.name === "companies").rows, 2);
  assert.equal(await count("companies"), 0);
  assert.equal((await target.query("SELECT platform_name FROM platform_settings")).rows[0].platform_name, "GIE Platform");
});

test("copie : mêmes valeurs, identifiants conservés, ids supprimés jamais réattribués", async () => {
  const result = await copySqliteToPg({ sqlitePath: sourcePath, connectionString: targetUrl });
  assert.equal(result.committed, true);

  const company = (await target.query("SELECT * FROM companies WHERE id = 12")).rows[0];
  assert.equal(company.name, 'L\'Atelier "Ouest"');
  assert.equal(company.parent_id, 5);
  assert.match(company.created_at, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  assert.equal((await target.query("SELECT montant_ttc FROM factures_recues")).rows[0].montant_ttc, 1234.56);
  assert.equal((await target.query("SELECT created_at FROM activity_logs")).rows[0].created_at, "2026-01-02 03:04:05");
  assert.equal(await count("company_modules"), 2);
  const settings = (await target.query("SELECT * FROM platform_settings")).rows;
  assert.equal(settings.length, 1);
  assert.equal(settings[0].platform_name, "GIE Source");

  const next = await target.query("INSERT INTO companies (name, slug) VALUES ('Nouvelle', 'nouvelle') RETURNING id");
  assert.equal(next.rows[0].id, 21, "l'id 20, attribué puis supprimé en source, n'est pas réutilisé");
  const nextUser = await target.query(
    "INSERT INTO users (username, email, password_hash, role, full_name) VALUES ('n', 'n@x.fr', 'h', 'employee', 'N') RETURNING id",
  );
  assert.equal(nextUser.rows[0].id, 41);
});

test("base cible non vide : copie refusée, rien n'est modifié", async () => {
  await assert.rejects(
    copySqliteToPg({ sqlitePath: sourcePath, connectionString: targetUrl }),
    /contient déjà des données[\s\S]*companies/,
  );
  assert.equal(await count("companies"), 3);
});

test("source invalide : refus détaillé avant toute écriture", async () => {
  const badPath = path.join(dir, "bad.sqlite");
  fs.copyFileSync(sourcePath, badPath);
  const bad = new Database(badPath);
  bad.exec(`
    UPDATE users SET company_id = 'abc' WHERE id = 40;
    UPDATE companies SET created_at = '08/10/2026' WHERE id = 5;
  `);
  bad.close();

  await assert.rejects(
    copySqliteToPg({ sqlitePath: badPath, connectionString: targetUrl, reset: true }),
    (err) =>
      /rien n'a été copié/.test(err.message) &&
      err.details.some((d) => d.startsWith("users.company_id")) &&
      err.details.some((d) => d.startsWith("companies.created_at")),
  );
  assert.equal(await count("companies"), 3, "la cible n'a pas été vidée");
});

test("reset : la cible est vidée puis recopiée", async () => {
  const result = await copySqliteToPg({ sqlitePath: sourcePath, connectionString: targetUrl, reset: true });
  assert.equal(result.committed, true);
  assert.equal(await count("companies"), 2);
  assert.equal(await count("users"), 1);
});
