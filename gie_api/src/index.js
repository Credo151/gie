import { createApp } from "./app.js";
import { config } from "./config.js";
import { dialect, initDb } from "./db/client.js";

await initDb();

const app = createApp();

app.listen(config.port, () => {
  console.log(`GIE API listening on http://localhost:${config.port} (base : ${dialect})`);
});
