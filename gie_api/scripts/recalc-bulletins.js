/**
 * Recalcule les bulletins avec la configuration fiscale actuelle de chaque entreprise.
 *
 *   npm run paie:recalc                               bulletins « En attente », toutes entreprises
 *   npm run paie:recalc -- --company 1                une seule entreprise
 *   npm run paie:recalc -- --include-paid             aussi les « Payé » (données de démo)
 *
 * En production, --include-paid exige --allow-production : un bulletin payé est un document remis.
 */
import { parseArgs } from "node:util";
import { config } from "../src/config.js";
import { closeDb, initDb, many } from "../src/db/client.js";
import { recalculateBulletins } from "../src/services/paieService.js";

const { values: args } = parseArgs({
  options: {
    company: { type: "string" },
    "include-paid": { type: "boolean", default: false },
    "allow-production": { type: "boolean", default: false },
  },
});

if (config.isProduction && args["include-paid"] && !args["allow-production"]) {
  console.error("NODE_ENV=production : --include-paid refusé sans --allow-production.");
  process.exit(1);
}

try {
  await initDb();
  const companyIds = args.company
    ? [Number(args.company)]
    : (await many("SELECT DISTINCT company_id FROM bulletins_paie ORDER BY company_id")).map((r) => r.company_id);

  let total = 0;
  for (const companyId of companyIds) {
    const count = await recalculateBulletins(companyId, { includePaid: args["include-paid"] });
    if (count) console.log(`Entreprise ${companyId} : ${count} bulletin(s) recalculé(s)`);
    total += count;
  }
  console.log(`${total} bulletin(s) recalculé(s)${args["include-paid"] ? " (payés inclus)" : ""}.`);
} finally {
  await closeDb();
}
