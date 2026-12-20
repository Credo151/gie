/**
 * Garde-fou contre l'exécution accidentelle des scripts de seed / reset / purge
 * sur une base de production ou une base PostgreSQL distante.
 *
 * Règles :
 * 1. Si `NODE_ENV === "production"`, toute opération destructive est refusée sans exception.
 * 2. Si `DATABASE_URL` est défini (PostgreSQL distant), `ALLOW_DESTRUCTIVE_SEED=yes`
 *    doit être explicitement passé dans l'environnement pour confirmer qu'il s'agit
 *    bien d'une base de démo ou de test (ex. `gie-demo`), jamais de la production.
 * 3. En local sur SQLite (`NODE_ENV` hors production et pas de `DATABASE_URL`),
 *    l'exécution reste directe pour le développement et les tests.
 */

export const ALLOW_DESTRUCTIVE_SEED_ENV = "ALLOW_DESTRUCTIVE_SEED";

export function isProductionEnv(env = process.env) {
  return String(env.NODE_ENV || "").trim().toLowerCase() === "production";
}

export function hasRemoteDatabaseUrl(env = process.env) {
  return Boolean(String(env.DATABASE_URL || "").trim());
}

export function isDestructiveSeedConfirmed(env = process.env) {
  return String(env[ALLOW_DESTRUCTIVE_SEED_ENV] || "").trim().toLowerCase() === "yes";
}

/**
 * Lève une erreur explicite si l'environnement interdit les opérations destructives.
 * @param {string} contextLabel — nom du script ou de la route appelante
 * @param {NodeJS.ProcessEnv} [env]
 */
export function assertDestructiveSeedAllowed(contextLabel, env = process.env) {
  if (isProductionEnv(env)) {
    const err = new Error(
      `[${contextLabel}] Opération destructive refusée : NODE_ENV=production. ` +
        "Les scripts de seed, demo:reset et purge sont interdits en production. " +
        "Pour créer uniquement le premier super-admin sans toucher aux données existantes, " +
        "utilisez : npm run create-super-admin",
    );
    err.status = 403;
    err.code = "DESTRUCTIVE_SEED_FORBIDDEN_IN_PROD";
    throw err;
  }

  if (hasRemoteDatabaseUrl(env) && !isDestructiveSeedConfirmed(env)) {
    const err = new Error(
      `[${contextLabel}] Opération destructive refusée : DATABASE_URL (PostgreSQL) est défini ` +
        `sans ${ALLOW_DESTRUCTIVE_SEED_ENV}=yes. ` +
        "Vérifiez que DATABASE_URL pointe vers une base de démo/test (jamais la production), " +
        `puis relancez avec ${ALLOW_DESTRUCTIVE_SEED_ENV}=yes.`,
    );
    err.status = 403;
    err.code = "DESTRUCTIVE_SEED_CONFIRMATION_REQUIRED";
    throw err;
  }
}
