/**
 * Copie la base SQLite (DATABASE_PATH, ou --from) vers PostgreSQL (DATABASE_URL).
 * La source est ouverte en lecture seule ; la cible doit être vide.
 *
 *   npm run db:copy-to-pg -- --dry-run      contrôle complet puis annulation
 *   npm run db:copy-to-pg                   copie
 *   npm run db:copy-to-pg -- --reset        vide d'abord la base cible (jamais en production)
 *   npm run db:copy-to-pg -- --from ./autre.sqlite
 */
import path from "node:path";
import { parseArgs } from "node:util";
import { config } from "../src/config.js";
import { copySqliteToPg } from "../src/db/pg/copyFromSqlite.js";

const { values: args } = parseArgs({
  options: {
    from: { type: "string" },
    "dry-run": { type: "boolean", default: false },
    reset: { type: "boolean", default: false },
    "allow-production": { type: "boolean", default: false },
  },
});

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!config.databaseUrl) fail("DATABASE_URL manquant : base PostgreSQL cible.");
if (config.isProduction && !args["allow-production"]) {
  fail("NODE_ENV=production : copie refusée. Les données locales ne vont jamais en production (--allow-production pour forcer).");
}
if (config.isProduction && args.reset) fail("--reset est interdit en production.");

const sqlitePath = path.resolve(args.from || config.databasePath);
const target = new URL(config.databaseUrl);
target.password = target.password ? "***" : "";
console.log(`Source : ${sqlitePath} (lecture seule)`);
console.log(`Cible  : ${target}${args["dry-run"] ? " — essai, rien ne sera conservé" : ""}`);

try {
  const { tables, committed } = await copySqliteToPg({
    sqlitePath,
    connectionString: config.databaseUrl,
    dryRun: args["dry-run"],
    reset: args.reset,
    log: (msg) => console.log(`  ${msg}`),
  });
  const total = tables.reduce((sum, t) => sum + t.rows, 0);
  console.log(
    committed
      ? `Copie terminée et vérifiée : ${total} ligne(s), ${tables.length} table(s).`
      : `Essai réussi : ${total} ligne(s) copiées et vérifiées, puis annulées.`,
  );
} catch (err) {
  fail(err.message);
}
