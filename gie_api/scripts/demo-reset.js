/**
 * Remet la base démo à zéro utile pour une présentation :
 * seed JSON (RH, CRM, factures, projets…) puis demo:prepare (paie + CA).
 *
 * Local (SQLite) :
 *   npm run demo:reset
 *
 * Vercel / Postgres (même machine, DATABASE_URL du projet) :
 *   DATABASE_URL=postgres://… SEED_SUPER_ADMIN_PASSWORD=… npm run demo:reset
 *
 * Ou via HTTP (si DEMO_RESET_SECRET est configuré sur Vercel) :
 *   curl -X POST https://gie-demo.vercel.app/api/demo/reset \
 *     -H "Authorization: Bearer $DEMO_RESET_SECRET"
 *
 * Ne jamais pointer DATABASE_URL vers une vraie production.
 */
import { closeDb, initDb } from "../src/db/client.js";
import { assertDestructiveSeedAllowed } from "../src/utils/destructiveSeedGuard.js";
import { runSeed } from "./seed.js";
import { runDemoPrepare } from "./demo-prepare.js";

async function main() {
  assertDestructiveSeedAllowed("demo:reset");
  const target = process.env.DATABASE_URL
    ? "PostgreSQL (DATABASE_URL)"
    : `SQLite (${process.env.DATABASE_PATH || "data/gie.sqlite"})`;
  console.log(`\n=== demo:reset → ${target} ===\n`);

  await initDb();
  const seedStats = await runSeed({ init: false });
  console.log("");
  await runDemoPrepare({ init: false });

  console.log("\n=== demo:reset terminé ===");
  console.log(
    `  projets=${seedStats.projets} · clients=${seedStats.clients} · employés=${seedStats.employes}`,
  );
}

try {
  await main();
} finally {
  await closeDb();
}
