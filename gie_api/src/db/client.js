/**
 * Accès base asynchrone : PostgreSQL si DATABASE_URL est défini, sinon SQLite (DATABASE_PATH).
 * Les services passent uniquement par ces fonctions. Paramètres positionnels « ? »
 * (tableau) ou nommés « @nom » (objet), convertis en $1, $2… pour PostgreSQL.
 * Alias en camelCase : toujours entre guillemets (`AS "fullName"`), sinon PostgreSQL
 * les renvoie en minuscules.
 *
 *   const rows = await many("SELECT * FROM factures WHERE company_id = ?", [companyId]);
 *   await run("UPDATE codes_promo SET code = @code WHERE id = @id", { code, id });
 *   const row  = await one("SELECT * FROM companies WHERE id = ?", [id]);       // null si absent
 *   const { id } = await run("INSERT INTO ... VALUES (?, ?)", [a, b]);
 *   await tx(async (db) => { await db.run(...); await db.run(...); });
 */
import { config } from "../config.js";

const driver = config.databaseUrl
  ? (await import("./pg/driver.js")).createPgDriver(config.databaseUrl)
  : (await import("./sqliteDriver.js")).createSqliteDriver();

export const { dialect, many, one, run, exec } = driver;

/**
 * Exécute `fn` dans une transaction (validée si `fn` réussit, annulée sinon) et
 * renvoie son résultat. Une transaction imbriquée rejoint la transaction en cours.
 * Les transactions s'exécutent une à la fois (SQLite : BEGIN IMMEDIATE ;
 * PostgreSQL : verrou consultatif). `fn` doit rester courte : pas d'e-mail ni d'HTTP.
 * @template T
 * @param {(db: { many: typeof many, one: typeof one, run: typeof run, exec: typeof exec }) => Promise<T>} fn
 * @returns {Promise<T>}
 */
export const tx = driver.tx;

/** Ouvre la base et applique les migrations (au démarrage de l'API). */
export const initDb = driver.init;

/** Ferme les connexions (fin des scripts). */
export const closeDb = driver.close;
