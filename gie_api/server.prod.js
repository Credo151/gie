import express from "express";
import { fileURLToPath } from "node:url";
import { createApp } from "./src/app.js";
import { config } from "./src/config.js";
import { initDb } from "./src/db/client.js";

await initDb();
const dist = fileURLToPath(new URL("../gie_platform/dist", import.meta.url));
const server = express();
server.set("trust proxy", 1);
server.use(express.static(dist));
server.use((req, res, next) => {
  if ((req.method !== "GET" && req.method !== "HEAD") || req.path === "/api" || req.path.startsWith("/api/")) return next();
  res.sendFile("index.html", { root: dist });
});
server.use(createApp());
server.listen(config.port, "0.0.0.0", () => console.log(`GIE sur le port ${config.port}`));
