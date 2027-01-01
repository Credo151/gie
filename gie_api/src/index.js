import { createApp } from "./app.js";
import { config } from "./config.js";
import { dialect, initDb } from "./db/client.js";
import { alignEntityMatriculePrefixes } from "./services/companySettingsService.js";
import { demarrerFileQuitus } from "./services/quitusTiersSync.js";
import { demarrerFacturationAbonnements } from "./services/abonnementsService.js";

await initDb();
const alignedPrefixes = await alignEntityMatriculePrefixes();
if (alignedPrefixes) {
  console.log(`[matricule] ${alignedPrefixes} préfixe(s) aligné(s) sur la règle d'entité`);
}

const app = createApp();

app.listen(config.port, () => {
  console.log(`GIE API listening on http://localhost:${config.port} (base : ${dialect})`);
});

demarrerFileQuitus();
demarrerFacturationAbonnements();
