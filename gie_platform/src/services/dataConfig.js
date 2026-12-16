/**
 * Configuration de la source des données.
 *
 * VITE_USE_MOCK_JSON=true  → charge les JSON depuis public/data/
 * VITE_API_BASE_URL défini → appelle l'API backend
 *
 * En développement, sans VITE_API_BASE_URL, on retombe sur le mock JSON.
 * En build production, pas de bascule silencieuse : sans URL d'API (et sans
 * VITE_USE_MOCK_JSON=true explicite), l'application refuse de démarrer.
 */
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";
const MOCK_EXPLICIT = import.meta.env.VITE_USE_MOCK_JSON === "true";
const IS_PRODUCTION_BUILD = import.meta.env.PROD;

const USE_MOCK_JSON = MOCK_EXPLICIT || (!IS_PRODUCTION_BUILD && !API_BASE_URL);

const DATA_CONFIG_ERROR =
  IS_PRODUCTION_BUILD && !MOCK_EXPLICIT && !API_BASE_URL
    ? "Configuration manquante : VITE_API_BASE_URL doit être défini au moment du build production."
    : null;

/** API lancée sur la machine : la connexion se fait sur /login, pas sur /connexxionn. */
const IS_LOCAL_API = /localhost|127\.0\.0\.1/.test(API_BASE_URL);

export { API_BASE_URL, USE_MOCK_JSON, DATA_CONFIG_ERROR, IS_LOCAL_API };
