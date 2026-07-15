/**
 * Configuration de la source des données.
 *
 * VITE_USE_MOCK_JSON=true  → charge les JSON depuis public/data/
 * VITE_USE_MOCK_JSON=false ou non défini + VITE_API_BASE_URL → appelle l'API backend
 */
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";
const USE_MOCK_JSON = import.meta.env.VITE_USE_MOCK_JSON === "true" || !API_BASE_URL;

export { API_BASE_URL, USE_MOCK_JSON };
