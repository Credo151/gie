/**
 * Tests de la couche d'accès base (src/db/client.js), sur une base SQLite temporaire.
 * Ne nécessite pas l'API lancée. Version PostgreSQL : scripts/test-pg-client.js.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gie-db-client-"));
process.env.DATABASE_PATH = path.join(dir, "test.sqlite");
process.env.DATABASE_URL = "";

const { many, one, run, exec, tx } = await import("../src/db/client.js");

before(async () => {
  await exec("CREATE TABLE notes (id INTEGER PRIMARY KEY AUTOINCREMENT, label TEXT NOT NULL, done INTEGER)");
});

after(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

test("run renvoie l'id généré, one / many relisent les lignes", async () => {
  const { id, changes } = await run("INSERT INTO notes (label, done) VALUES (?, ?)", ["a", true]);
  assert.equal(changes, 1);
  assert.equal(typeof id, "number");
  const row = await one("SELECT * FROM notes WHERE id = ?", [id]);
  assert.equal(row.label, "a");
  assert.equal(row.done, 1, "les booléens sont stockés en 1 / 0");
  assert.equal(await one("SELECT * FROM notes WHERE id = ?", [-1]), null);
  const rows = await many("SELECT * FROM notes WHERE label = ?", ["a"]);
  assert.equal(rows.length, 1);
});

test("paramètres nommés (@nom) passés en objet", async () => {
  const { id } = await run("INSERT INTO notes (label, done) VALUES (@label, @done)", {
    label: "nommé",
    done: false,
  });
  const row = await one("SELECT * FROM notes WHERE id = @id AND label = @label", { id, label: "nommé" });
  assert.equal(row.done, 0);
});

test("undefined est lié comme NULL", async () => {
  const { id } = await run("INSERT INTO notes (label, done) VALUES (?, ?)", ["b", undefined]);
  assert.equal((await one("SELECT done FROM notes WHERE id = ?", [id])).done, null);
});

test("tx valide si la fonction réussit et renvoie son résultat", async () => {
  const result = await tx(async (db) => {
    await db.run("INSERT INTO notes (label) VALUES (?)", ["tx-ok-1"]);
    await db.run("INSERT INTO notes (label) VALUES (?)", ["tx-ok-2"]);
    return "fini";
  });
  assert.equal(result, "fini");
  assert.equal((await many("SELECT id FROM notes WHERE label LIKE 'tx-ok-%'")).length, 2);
});

test("tx annule tout si la fonction échoue", async () => {
  await assert.rejects(
    tx(async (db) => {
      await db.run("INSERT INTO notes (label) VALUES (?)", ["tx-ko"]);
      throw new Error("échec volontaire");
    }),
    /échec volontaire/,
  );
  assert.equal(await one("SELECT id FROM notes WHERE label = ?", ["tx-ko"]), null);

  await assert.rejects(
    tx(async (db) => {
      await db.run("INSERT INTO notes (label) VALUES (?)", ["tx-ko-sql"]);
      await db.run("INSERT INTO notes (label) VALUES (?)", [null]);
    }),
  );
  assert.equal(await one("SELECT id FROM notes WHERE label = ?", ["tx-ko-sql"]), null);
});

test("une tx imbriquée rejoint la transaction en cours", async () => {
  await assert.rejects(
    tx(async (db) => {
      await db.run("INSERT INTO notes (label) VALUES (?)", ["outer"]);
      await tx(async (inner) => {
        await inner.run("INSERT INTO notes (label) VALUES (?)", ["inner"]);
      });
      throw new Error("annule les deux");
    }),
  );
  assert.equal((await many("SELECT id FROM notes WHERE label IN ('outer', 'inner')")).length, 0);

  await tx(async (db) => {
    await tx(async (inner) => inner.run("INSERT INTO notes (label) VALUES (?)", ["inner-ok"]));
    await db.run("INSERT INTO notes (label) VALUES (?)", ["outer-ok"]);
  });
  assert.equal((await many("SELECT id FROM notes WHERE label IN ('outer-ok', 'inner-ok')")).length, 2);
});
