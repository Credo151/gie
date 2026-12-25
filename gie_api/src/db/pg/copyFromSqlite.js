import Database from "better-sqlite3";
import pg from "pg";
import { pgTypes } from "./driver.js";
import { migratePg } from "./migrate.js";

const DATETIME_TEXT = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
// Tables pré-remplies par les migrations (001 platform_settings, 030 pricing_plans), remplacées par la source.
const BOOTSTRAP_TABLES = new Set(["platform_settings", "pricing_plans"]);
const MAX_PARAMS = 30000;
const MAX_REPORTED_PROBLEMS = 20;

const quote = (name) => `"${name.replace(/"/g, '""')}"`;

class CopyError extends Error {
  constructor(message, details = []) {
    const shown = details.slice(0, MAX_REPORTED_PROBLEMS);
    const more = details.length > shown.length ? `\n  … et ${details.length - shown.length} autre(s)` : "";
    super(details.length ? `${message}\n  - ${shown.join("\n  - ")}${more}` : message);
    this.details = details;
  }
}

async function readPgSchema(client) {
  const { rows: columns } = await client.query(`
    SELECT table_name, column_name, data_type, is_identity
    FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name <> 'schema_migrations'
    ORDER BY table_name, ordinal_position
  `);
  const { rows: keys } = await client.query(`
    SELECT tc.table_name, kcu.column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON kcu.constraint_name = tc.constraint_name AND kcu.table_schema = tc.table_schema
    WHERE tc.constraint_type = 'PRIMARY KEY' AND tc.table_schema = current_schema()
    ORDER BY kcu.ordinal_position
  `);
  const { rows: foreignKeys } = await client.query(`
    SELECT DISTINCT cl.relname AS child, pa.relname AS parent
    FROM pg_constraint c
    JOIN pg_class cl ON cl.oid = c.conrelid
    JOIN pg_class pa ON pa.oid = c.confrelid
    WHERE c.contype = 'f' AND c.connamespace = current_schema()::regnamespace
  `);

  const tables = new Map();
  for (const col of columns) {
    if (!tables.has(col.table_name)) {
      tables.set(col.table_name, { columns: new Map(), primaryKey: [], parents: new Set() });
    }
    tables.get(col.table_name).columns.set(col.column_name, col);
  }
  for (const key of keys) tables.get(key.table_name)?.primaryKey.push(key.column_name);
  for (const fk of foreignKeys) {
    if (fk.child !== fk.parent) tables.get(fk.child)?.parents.add(fk.parent);
  }
  return tables;
}

/** Parents avant enfants, pour que chaque clé étrangère pointe vers une ligne déjà copiée. */
function insertionOrder(tables) {
  const ordered = [];
  const visited = new Set();
  const visit = (name) => {
    if (visited.has(name)) return;
    visited.add(name);
    for (const parent of tables.get(name).parents) visit(parent);
    ordered.push(name);
  };
  [...tables.keys()].sort().forEach(visit);
  return ordered;
}

function sqliteColumns(sqlite, table) {
  return sqlite.prepare(`PRAGMA table_info(${quote(table)})`).all().map((col) => col.name);
}

/** Valeurs que PostgreSQL refuserait ou modifierait : arrêt avant toute écriture. */
function checkSource(sqlite, pgTables, sourceTables) {
  const problems = [];

  for (const table of sourceTables) {
    const pgTable = pgTables.get(table);
    if (!pgTable) {
      problems.push(`table ${table} absente du schéma PostgreSQL (ses données seraient perdues)`);
      continue;
    }
    for (const column of sqliteColumns(sqlite, table)) {
      const pgColumn = pgTable.columns.get(column);
      if (!pgColumn) {
        problems.push(`colonne ${table}.${column} absente du schéma PostgreSQL`);
        continue;
      }
      const col = quote(column);
      const from = quote(table);
      const count = (where) => sqlite.prepare(`SELECT COUNT(*) AS n FROM ${from} WHERE ${where}`).get().n;
      const allowed = {
        integer: "('integer', 'null')",
        "double precision": "('integer', 'real', 'null')",
      }[pgColumn.data_type] ?? "('text', 'null')";
      const badType = count(`typeof(${col}) NOT IN ${allowed}`);
      if (badType) problems.push(`${table}.${column} : ${badType} valeur(s) incompatibles avec ${pgColumn.data_type}`);
      if (pgColumn.data_type === "integer") {
        const outOfRange = count(`typeof(${col}) = 'integer' AND (${col} > 2147483647 OR ${col} < -2147483648)`);
        if (outOfRange) problems.push(`${table}.${column} : ${outOfRange} entier(s) hors limites PostgreSQL`);
      }
      if (pgColumn.data_type === "integer") {
        const outOfRange = count(`typeof(${col}) = 'integer' AND (${col} > 2147483647 OR ${col} < -2147483648)`);
        if (outOfRange) problems.push(`${table}.${column} : ${outOfRange} entier(s) hors limites PostgreSQL`);
      }

      if (pgColumn.data_type === "timestamp without time zone") {
        const badDates = sqlite
          .prepare(`SELECT ${col} AS v FROM ${from} WHERE ${col} IS NOT NULL`)
          .all()
          .filter((row) => typeof row.v !== "string" || !DATETIME_TEXT.test(row.v));
        if (badDates.length) {
          problems.push(
            `${table}.${column} : ${badDates.length} date(s) hors format AAAA-MM-JJ HH:MM:SS (ex. ${JSON.stringify(badDates[0].v)})`,
          );
        }
      }
      if (pgColumn.data_type === "text") {
        const nul = count(`typeof(${col}) = 'text' AND instr(${col}, char(0)) > 0`);
        if (nul) problems.push(`${table}.${column} : ${nul} texte(s) contenant un caractère nul`);
      }
    }
  }

  for (const violation of sqlite.prepare("PRAGMA foreign_key_check").all()) {
    problems.push(`${violation.table} ligne ${violation.rowid} : référence vers ${violation.parent} inexistante`);
  }
  return problems;
}

async function insertRows(client, table, columns, rows) {
  const perBatch = Math.max(1, Math.floor(MAX_PARAMS / columns.length));
  const columnList = columns.map(quote).join(", ");
  for (let start = 0; start < rows.length; start += perBatch) {
    const batch = rows.slice(start, start + perBatch);
    const values = [];
    const tuples = batch.map((row) => {
      const placeholders = row.map((value) => {
        values.push(value);
        return `$${values.length}`;
      });
      return `(${placeholders.join(", ")})`;
    });
    await client.query(`INSERT INTO ${quote(table)} (${columnList}) VALUES ${tuples.join(", ")}`, values);
  }
}

/** Compare chaque ligne copiée à la source (clé primaire → valeurs). */
async function verifyTable(client, table, columns, primaryKey, sourceRows) {
  const keyIndexes = primaryKey.map((key) => columns.indexOf(key));
  const keyOf = (row) => JSON.stringify(keyIndexes.map((i) => row[i]));
  const { rows: targetRows } = await client.query({
    text: `SELECT ${columns.map(quote).join(", ")} FROM ${quote(table)}`,
    rowMode: "array",
  });
  const problems = [];
  if (targetRows.length !== sourceRows.length) {
    problems.push(`${table} : ${sourceRows.length} ligne(s) en source, ${targetRows.length} copiée(s)`);
  }
  const targetByKey = new Map(targetRows.map((row) => [keyOf(row), row]));
  for (const source of sourceRows) {
    const target = targetByKey.get(keyOf(source));
    if (!target) {
      problems.push(`${table} ${keyOf(source)} : ligne absente`);
      continue;
    }
    columns.forEach((column, i) => {
      if ((source[i] ?? null) !== (target[i] ?? null)) {
        problems.push(
          `${table} ${keyOf(source)}.${column} : ${JSON.stringify(source[i])} → ${JSON.stringify(target[i])}`,
        );
      }
    });
  }
  return problems;
}

/**
 * Copie une base SQLite (ouverte en lecture seule) vers une base PostgreSQL vide :
 * contrôles préalables, copie et vérification ligne à ligne dans une seule transaction.
 * @param {{ sqlitePath: string, connectionString: string, dryRun?: boolean, reset?: boolean,
 *   log?: (msg: string) => void }} options
 *   dryRun : tout est fait puis annulé ; reset : vide d'abord la base cible.
 * @returns {Promise<{ tables: { name: string, rows: number }[], committed: boolean }>}
 */
export async function copySqliteToPg({ sqlitePath, connectionString, dryRun = false, reset = false, log = () => {} }) {
  const sqlite = new Database(sqlitePath, { readonly: true, fileMustExist: true });
  const client = new pg.Client({ connectionString, types: pgTypes, options: "-c TimeZone=UTC" });
  try {
    await migratePg(connectionString, { log });
    await client.connect();

    const pgTables = await readPgSchema(client);
    const sourceTables = sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all()
      .map((row) => row.name);

    const problems = checkSource(sqlite, pgTables, sourceTables);
    if (problems.length) throw new CopyError("Données source incompatibles, rien n'a été copié :", problems);

    const order = insertionOrder(pgTables).filter((table) => sourceTables.includes(table));
    const missing = [...pgTables.keys()].filter((table) => !sourceTables.includes(table));
    if (missing.length) log(`Tables absentes de la source, laissées vides : ${missing.join(", ")}`);

    await client.query("BEGIN");
    try {
      if (reset) {
        await client.query(
          `TRUNCATE ${[...pgTables.keys()].filter((t) => !BOOTSTRAP_TABLES.has(t)).map(quote).join(", ")} RESTART IDENTITY CASCADE`,
        );
      }
      const notEmpty = [];
      for (const table of pgTables.keys()) {
        if (BOOTSTRAP_TABLES.has(table)) continue;
        const { rows } = await client.query(`SELECT EXISTS (SELECT 1 FROM ${quote(table)}) AS found`);
        if (rows[0].found) notEmpty.push(table);
      }
      if (notEmpty.length) {
        throw new CopyError("La base PostgreSQL contient déjà des données (rien n'a été modifié) :", notEmpty);
      }
      for (const table of BOOTSTRAP_TABLES) {
        if (sourceTables.includes(table)) {
          await client.query(`DELETE FROM ${quote(table)}`);
        }
      }

      const report = [];
      const verifyProblems = [];
      for (const table of order) {
        const columns = sqliteColumns(sqlite, table);
        const rows = sqlite.prepare(`SELECT ${columns.map(quote).join(", ")} FROM ${quote(table)}`).raw().all();
        await insertRows(client, table, columns, rows);
        verifyProblems.push(...(await verifyTable(client, table, columns, pgTables.get(table).primaryKey, rows)));
        report.push({ name: table, rows: rows.length });
        log(`${table.padEnd(28)} ${String(rows.length).padStart(7)} ligne(s)`);
      }
      if (verifyProblems.length) {
        throw new CopyError("Vérification échouée, copie annulée :", verifyProblems);
      }

      if (dryRun) {
        await client.query("ROLLBACK");
        return { tables: report, committed: false };
      }

      // Comme SQLite (AUTOINCREMENT), un id déjà attribué puis supprimé n'est jamais réutilisé.
      const hasSequences = sqlite
        .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'")
        .get();
      const lastIssued = new Map(
        hasSequences ? sqlite.prepare("SELECT name, seq FROM sqlite_sequence").raw().all() : [],
      );
      for (const [table, { columns }] of pgTables) {
        for (const column of columns.values()) {
          if (column.is_identity !== "YES") continue;
          await client.query(
            `SELECT setval(pg_get_serial_sequence($1, $2), GREATEST(COALESCE(MAX(${quote(column.column_name)}), 0), $3::integer) + 1, false) FROM ${quote(table)}`,
            [table, column.column_name, lastIssued.get(table) ?? 0],
          );
        }
      }
      await client.query("COMMIT");
      return { tables: report, committed: true };
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    }
  } finally {
    sqlite.close();
    await client.end().catch(() => {});
  }
}
