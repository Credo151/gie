/**
 * Point d'entrée Vercel (déploiement de démonstration) : l'API Express de gie_api
 * servie sous /api, sur le même domaine que le front (cookie de session « lax »).
 * Sur Vercel le disque est éphémère : PostgreSQL (DATABASE_URL) est obligatoire.
 */
if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL manquant : configurez la base PostgreSQL dans le projet Vercel.");
}

const { initDb } = await import("../gie_api/src/db/client.js");
const { createApp } = await import("../gie_api/src/app.js");

await initDb();

export default createApp();
