import { AsyncLocalStorage } from "node:async_hooks";
import pg from "pg";
import { migratePg } from "./migrate.js";

/** Tables sans colonne `id` : pas de `RETURNING id` sur leurs INSERT. */
const TABLES_WITHOUT_ID = new Set([
  "company_modules",
  "platform_user_permissions",
  "schema_migrations",
  "employee_headcount_peaks",
  "employee_quota_alerts",
]);
// Verrou de toutes les transactions : une écriture transactionnelle à la fois, comme SQLite.
// Les services lisent puis écrivent (numéros de facture, matricules, soldes de congés).
const WRITE_LOCK_KEY = 4712027;

const OID_INT8 = 20;
const OID_NUMERIC = 1700;
const OID_DATE = 1082;
const OID_TIMESTAMP = 1114;

/** Résultats identiques à SQLite : COUNT/SUM en nombres, dates « AAAA-MM-JJ HH:MM:SS » en texte. */
export const pgTypes = {
  getTypeParser(oid, format) {
    if (oid === OID_INT8) {
      return (value) => {
        const n = Number(value);
        return Number.isSafeInteger(n) ? n : value;
      };
    }
    if (oid === OID_NUMERIC) return (value) => Number(value);
    if (oid === OID_TIMESTAMP || oid === OID_DATE) return (value) => value;
    return pg.types.getTypeParser(oid, format);
  },
};

/** Même liaison que SQLite : booléens en 1 / 0 ; undefined et NaN en NULL. */
function bindValue(value) {
  if (value === undefined) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "number" && !Number.isFinite(value)) return null;
  return value;
}

/** Longueur d'un littéral '…' ou identifiant "…" commençant à `start` (guillemet doublé = échappé). */
function quotedLength(sql, start) {
  const quote = sql[start];
  let i = start + 1;
  while (i < sql.length) {
    if (sql[i] === quote) {
      if (sql[i + 1] === quote) {
        i += 2;
        continue;
      }
      return i - start + 1;
    }
    i += 1;
  }
  return sql.length - start;
}

/**
 * « ? » (tableau) ou « @nom » (objet) → $1, $2… Les littéraux, identifiants entre
 * guillemets et commentaires ne sont pas modifiés.
 */
export function toPgQuery(sql, params = []) {
  const named = !Array.isArray(params);
  const values = [];
  const indexByName = new Map();
  let text = "";
  let i = 0;

  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];
    if (ch === "'" || ch === '"') {
      const len = quotedLength(sql, i);
      text += sql.slice(i, i + len);
      i += len;
    } else if (ch === "-" && next === "-") {
      const end = sql.indexOf("\n", i) === -1 ? sql.length : sql.indexOf("\n", i);
      text += sql.slice(i, end);
      i = end;
    } else if (ch === "/" && next === "*") {
      const close = sql.indexOf("*/", i + 2);
      const end = close === -1 ? sql.length : close + 2;
      text += sql.slice(i, end);
      i = end;
    } else if (ch === "?" && !named) {
      values.push(bindValue(params[values.length]));
      text += `$${values.length}`;
      i += 1;
    } else if (ch === "@" && named && /[A-Za-z_]/.test(next ?? "")) {
      const name = /^@([A-Za-z_]\w*)/.exec(sql.slice(i))[1];
      if (!indexByName.has(name)) {
        if (!Object.hasOwn(params, name)) throw new RangeError(`Paramètre nommé manquant : @${name}`);
        values.push(bindValue(params[name]));
        indexByName.set(name, values.length);
      }
      text += `$${indexByName.get(name)}`;
      i += name.length + 1;
    } else {
      text += ch;
      i += 1;
    }
  }

  if (!named && values.length !== params.length) {
    throw new RangeError(`${params.length} paramètre(s) fourni(s) pour ${values.length} « ? »`);
  }
  return { text, values };
}

const INSERT_PATTERN = /^\s*INSERT\s+INTO\s+(\w+)\s*(\(\s*id\s*,)?/i;

export function createPgDriver(connectionString) {
  // CURRENT_TIMESTAMP doit être en UTC. Si un pooler refuse `options` :
  // ALTER DATABASE <base> SET timezone TO 'UTC'.
  const pool = new pg.Pool({ connectionString, types: pgTypes, options: "-c TimeZone=UTC" });
  pool.on("error", (err) => {
    console.error("[db] connexion PostgreSQL inactive en erreur :", err.message);
  });

  /** Connexion de la transaction en cours (même via many/one/run partagés), sinon le pool. */
  const txContext = new AsyncLocalStorage();
  const connection = () => {
    const current = txContext.getStore();
    return current?.active ? current.conn : pool;
  };

  async function query(sql, params) {
    const { text, values } = toPgQuery(sql, params);
    return connection().query(text, values);
  }

  const client = {
    async many(sql, params = []) {
      return (await query(sql, params)).rows;
    },
    async one(sql, params = []) {
      return (await query(sql, params)).rows[0] ?? null;
    },
    /** @returns {Promise<{ id: number|null, changes: number }>} */
    async run(sql, params = []) {
      const insert = INSERT_PATTERN.exec(sql);
      const table = insert?.[1].toLowerCase();
      const returning = insert && !TABLES_WITHOUT_ID.has(table) && !/\bRETURNING\b/i.test(sql);
      const result = await query(returning ? `${sql.replace(/[\s;]+$/, "")} RETURNING id` : sql, params);
      if (insert?.[2] && result.rowCount > 0) {
        // id imposé (seed, reprise de données) : la séquence repart après le plus grand id.
        await connection().query(
          `SELECT setval(pg_get_serial_sequence($1, 'id'), (SELECT MAX(id) FROM ${table}))`,
          [table],
        );
      }
      return {
        id: returning ? (result.rows[0]?.id ?? null) : null,
        changes: result.rowCount ?? 0,
      };
    },
    async exec(sql) {
      await connection().query(sql);
    },
  };

  async function tx(fn) {
    if (txContext.getStore()?.active) return fn(client);
    const conn = await pool.connect();
    const context = { conn, active: true };
    let broken = false;
    try {
      await conn.query("BEGIN");
      await conn.query("SELECT pg_advisory_xact_lock($1)", [WRITE_LOCK_KEY]);
      const result = await txContext.run(context, () => fn(client));
      await conn.query("COMMIT");
      return result;
    } catch (err) {
      await conn.query("ROLLBACK").catch(() => {
        broken = true;
      });
      throw err;
    } finally {
      // Une promesse lancée sans await dans `fn` ne doit pas réutiliser la connexion rendue.
      context.active = false;
      conn.release(broken);
    }
  }

  return {
    dialect: "postgres",
    ...client,
    tx,
    async init() {
      await migratePg(connectionString, { log: (msg) => console.log(`[db] ${msg}`) });
      await pool.query("SELECT 1");
    },
    async close() {
      await pool.end();
    },
  };
}
