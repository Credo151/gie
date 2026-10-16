import { getDb } from "../db.js";

/** SQLite ne lie ni booléens ni undefined : true/false → 1/0, undefined → null. */
function bindValue(value) {
  if (value === undefined) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  return value;
}

/** Arguments pour better-sqlite3 : valeurs positionnelles, ou un objet pour « @nom ». */
function bind(params) {
  if (Array.isArray(params)) return params.map(bindValue);
  return [Object.fromEntries(Object.entries(params).map(([key, value]) => [key, bindValue(value)]))];
}

export function createSqliteDriver() {
  const client = {
    async many(sql, params = []) {
      return getDb().prepare(sql).all(...bind(params));
    },
    async one(sql, params = []) {
      return getDb().prepare(sql).get(...bind(params)) ?? null;
    },
    async run(sql, params = []) {
      const result = getDb().prepare(sql).run(...bind(params));
      return {
        id: result.lastInsertRowid != null ? Number(result.lastInsertRowid) : null,
        changes: result.changes,
      };
    },
    async exec(sql) {
      getDb().exec(sql);
    },
  };

  let transactionDepth = 0;

  /**
   * SQLite n'a qu'une connexion : `fn` ne doit attendre (`await`) que des requêtes
   * de ce client, jamais d'autre I/O (e-mail, HTTP…) — sinon une autre requête HTTP
   * pourrait s'exécuter au milieu de la transaction.
   */
  async function tx(fn) {
    if (transactionDepth > 0) return fn(client);
    const db = getDb();
    db.exec("BEGIN IMMEDIATE");
    transactionDepth += 1;
    try {
      const result = await fn(client);
      db.exec("COMMIT");
      return result;
    } catch (err) {
      if (db.inTransaction) db.exec("ROLLBACK");
      throw err;
    } finally {
      transactionDepth -= 1;
    }
  }

  return {
    dialect: "sqlite",
    ...client,
    tx,
    async init() {
      getDb();
    },
    async close() {},
  };
}
