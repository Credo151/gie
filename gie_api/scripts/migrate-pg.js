import { config } from "../src/config.js";
import { migratePg } from "../src/db/pg/migrate.js";

if (!config.databaseUrl) {
  console.error("DATABASE_URL manquant (ex. postgres://user:pass@localhost:5432/gie_api).");
  process.exit(1);
}

try {
  const applied = await migratePg(config.databaseUrl, { log: console.log });
  console.log(applied.length ? `${applied.length} migration(s) appliquée(s).` : "Schéma déjà à jour.");
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
