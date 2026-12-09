/**
 * Client HTTP vers Quitus (étape 1 — récupération des données comptables).
 *
 * Idée à retenir pour expliquer aux collègues :
 * - Quitus = source de vérité comptable
 * - GIE n'écrit RIEN dans Quitus : lecture seule
 * - Le chef se connecte à GIE ; c'est le SERVEUR GIE qui parle à Quitus
 *   avec un compte technique (QUITUS_EMAIL / QUITUS_PASSWORD)
 *
 * Flux :
 * 1) POST /api/common/sessions  → token Bearer
 * 2) GET  /api/plateforme/societes
 * 3) GET  /api/comptabilite/societes/{id}/resume-gie
 * 4) GET  /api/comptabilite/societes/{id}/resume-gie-tiers
 * Si 401 → on refait le login une fois, puis on réessaie.
 */

import { config } from "../config.js";

/** Cache mémoire du token Quitus (process Node). Suffisant en local / un serveur. */
let cachedToken = null;
let cachedExpiresAt = null; // Date ISO ou null

function assertConfigured() {
  const { apiUrl, email, password } = config.quitus;
  if (!apiUrl || !email || !password) {
    const err = new Error(
      "Quitus non configuré : définir QUITUS_API_URL, QUITUS_EMAIL et QUITUS_PASSWORD dans gie_api/.env",
    );
    err.status = 503;
    throw err;
  }
}

function tokenStillValid() {
  if (!cachedToken) return false;
  if (!cachedExpiresAt) return true;
  // Marge de 60 s pour éviter d'utiliser un token juste avant expiration
  return Date.parse(cachedExpiresAt) - Date.now() > 60_000;
}

/**
 * Ouvre une session Quitus avec le compte service.
 * @returns {Promise<string>} token Bearer
 */
export async function loginQuitus() {
  assertConfigured();
  const { apiUrl, email, password } = config.quitus;

  const res = await fetch(`${apiUrl}/api/common/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ email, password }),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(
      body.message || body.detail || `Login Quitus échoué (${res.status})`,
    );
    err.status = res.status === 401 ? 502 : res.status;
    throw err;
  }

  cachedToken = body.token;
  cachedExpiresAt = body.expires_at || null;
  if (!cachedToken) {
    const err = new Error("Login Quitus : réponse sans token");
    err.status = 502;
    throw err;
  }
  return cachedToken;
}

/** Invalide le cache (après un 401). */
export function clearQuitusSession() {
  cachedToken = null;
  cachedExpiresAt = null;
}

async function getToken() {
  if (tokenStillValid()) return cachedToken;
  return loginQuitus();
}

/**
 * Appel authentifié vers Quitus, avec un retry automatique si 401.
 * @param {string} path - ex. "/api/plateforme/societes"
 * @param {RequestInit} [options]
 */
async function quitusFetch(path, options = {}) {
  assertConfigured();
  const url = `${config.quitus.apiUrl}${path}`;

  const doFetch = async (token) =>
    fetch(url, {
      ...options,
      headers: {
        Accept: "application/json",
        ...(options.headers || {}),
        Authorization: `Bearer ${token}`,
      },
    });

  let token = await getToken();
  let res = await doFetch(token);

  // Token expiré côté Quitus → nouveau login + 1 seul nouvel essai
  if (res.status === 401) {
    clearQuitusSession();
    token = await loginQuitus();
    res = await doFetch(token);
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(
      body.message || body.detail || `Quitus ${path} → ${res.status}`,
    );
    err.status = res.status;
    err.payload = body;
    throw err;
  }
  return body;
}

/** Liste des sociétés visibles par le compte service Quitus. */
export async function listQuitusSocietes() {
  return quitusFetch("/api/plateforme/societes");
}

/**
 * État GIE côté Quitus (active + modules autorisés).
 * @param {string|number} societeId
 * @returns {Promise<{ active: boolean, source?: string|null, gie_modules?: string[], company_id?: string }>}
 */
export async function getQuitusGieStatus(societeId) {
  const id = encodeURIComponent(String(societeId));
  return quitusFetch(`/api/plateforme/societes/${id}/gie`);
}

/**
 * Résumé comptable lecture seule pour une société Quitus.
 * @param {string|number} societeId
 */
export async function getResumeGie(societeId) {
  const id = encodeURIComponent(String(societeId));
  return quitusFetch(`/api/comptabilite/societes/${id}/resume-gie`);
}

/**
 * Clients / fournisseurs + soldes (contrat resume-gie-tiers).
 * @param {string|number} societeId
 */
export async function getResumeGieTiers(societeId) {
  const id = encodeURIComponent(String(societeId));
  return quitusFetch(`/api/comptabilite/societes/${id}/resume-gie-tiers`);
}
